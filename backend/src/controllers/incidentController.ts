import { randomInt } from 'node:crypto';
import { Response } from 'express';
import { z } from 'zod';
import { pool } from '../config/db';
import type { AuthenticatedRequest } from '../middleware/auth';
import type { ReportIncidentInput } from '../schemas/incidentSchemas';
import {
  clearNotifiedDrivers,
  dispatchNearestAmbulances,
  getNotifiedDrivers,
} from '../services/dispatchService';
import { notifyPoliceCorridor } from '../services/corridorService';
import { findNearbyRealHospitals } from '../services/placesService';
import { computeTrafficAwareRoute } from '../services/routingService';
import { getIoInstance } from '../sockets/ioRegistry';
import { decodePolyline } from '../services/routingService';
import type { IncidentSeverity } from '../types';

interface DbIncidentRow {
  id: string;
  incident_code: string;
  reporter_id: string;
  ambulance_id: string | null;
  hospital_id: string | null;
  severity: 'MINOR' | 'SEVERE' | 'CRITICAL';
  incident_type: string;
  lat: number;
  lng: number;
  status: string;
  route_polyline: string | null;
  witness_count: number;
  created_at: string;
}

function generateIncidentCode(): string {
  return `RW-${randomInt(1000, 9999)}`;
}

export async function reportIncident(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  if (!req.user) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  const { lat, lng, severity, incidentType } = req.body as ReportIncidentInput;

  try {
    // 1. Spatial deduplication: active incident within 100m created in the last 3 minutes
    const duplicateCheck = await pool.query<{ id: string }>(
      `SELECT id
       FROM incidents
       WHERE status IN ('REPORTED', 'ACCEPTED', 'PATIENT_PICKED')
         AND created_at >= NOW() - INTERVAL '3 minutes'
         AND ST_DWithin(
           accident_location,
           ST_SetSRID(ST_MakePoint($2, $1), 4326)::geography,
           100
         )
       ORDER BY created_at DESC
       LIMIT 1`,
      [lat, lng]
    );

    if (duplicateCheck.rows.length > 0) {
      const existingId = duplicateCheck.rows[0].id;
      const updated = await pool.query<DbIncidentRow>(
        `UPDATE incidents
         SET witness_count = witness_count + 1
         WHERE id = $1
         RETURNING
           id,
           incident_code,
           reporter_id,
           ambulance_id,
           hospital_id,
           severity,
           incident_type,
           ST_Y(accident_location::geometry) AS lat,
           ST_X(accident_location::geometry) AS lng,
           status,
           route_polyline,
           witness_count,
           created_at`,
        [existingId]
      );

      res.status(200).json({
        merged: true,
        incident: updated.rows[0],
      });
      return;
    }

    // 2. Insert new REPORTED incident with a unique incident_code
    let insertedRow: DbIncidentRow | null = null;
    for (let attempt = 0; attempt < 5; attempt++) {
      const code = generateIncidentCode();
      try {
        const insertResult = await pool.query<DbIncidentRow>(
          `INSERT INTO incidents (
             incident_code, reporter_id, severity, incident_type, accident_location, status
           )
           VALUES (
             $1, $2, $3, $4, ST_SetSRID(ST_MakePoint($6, $5), 4326)::geography, 'REPORTED'
           )
           RETURNING
             id,
             incident_code,
             reporter_id,
             ambulance_id,
             hospital_id,
             severity,
             incident_type,
             ST_Y(accident_location::geometry) AS lat,
             ST_X(accident_location::geometry) AS lng,
             status,
             route_polyline,
             witness_count,
             created_at`,
          [code, req.user.userId, severity, incidentType, lat, lng]
        );
        insertedRow = insertResult.rows[0];
        break;
      } catch (err) {
        const isUniqueViolation =
          typeof err === 'object' && err !== null && (err as { code?: string }).code === '23505';
        if (!isUniqueViolation || attempt === 4) {
          throw err;
        }
      }
    }

    if (!insertedRow) {
      res.status(500).json({ error: 'Failed to generate unique incident code' });
      return;
    }

    // 3. Trigger nearest-ambulance dispatch matcher
    const { notifiedDriverIds } = await dispatchNearestAmbulances({
      id: insertedRow.id,
      incidentCode: insertedRow.incident_code,
      lat: insertedRow.lat,
      lng: insertedRow.lng,
      severity: insertedRow.severity,
      incidentType: insertedRow.incident_type,
    });

    res.status(201).json({
      merged: false,
      incident: insertedRow,
      dispatchedDriversCount: notifiedDriverIds.length,
    });
  } catch (err) {
    console.error('[reportIncident] Error:', err);
    res.status(500).json({ error: 'Failed to report emergency incident' });
  }
}

const incidentIdParamSchema = z.string().uuid('Invalid incident ID');

interface LockedIncidentRow {
  id: string;
  incident_code: string;
  reporter_id: string;
  severity: IncidentSeverity;
  status: string;
  lat: number;
  lng: number;
}

interface LockedAmbulanceRow {
  id: string;
  driver_id: string;
  plate_number: string;
  ambulance_type: 'ALS' | 'BLS';
  status: string;
  is_verified: boolean;
  lat: number | null;
  lng: number | null;
}

export async function acceptIncident(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  if (!req.user) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  const parsedId = incidentIdParamSchema.safeParse(req.params.id);
  if (!parsedId.success) {
    res.status(400).json({ error: 'Invalid incident ID format' });
    return;
  }
  const incidentId = parsedId.data;
  const driverId = req.user.userId;

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // Lock incident row to prevent double-booking race conditions
    const incidentRes = await client.query<LockedIncidentRow>(
      `SELECT
         id,
         incident_code,
         reporter_id,
         severity,
         status,
         ST_Y(accident_location::geometry) AS lat,
         ST_X(accident_location::geometry) AS lng
       FROM incidents
       WHERE id = $1
       FOR UPDATE`,
      [incidentId]
    );

    const lockedIncident = incidentRes.rows[0];
    if (!lockedIncident) {
      await client.query('ROLLBACK');
      res.status(404).json({ error: 'Incident not found' });
      return;
    }

    if (lockedIncident.status !== 'REPORTED') {
      await client.query('ROLLBACK');
      res.status(409).json({
        error: 'Incident has already been accepted by another ambulance or closed',
      });
      return;
    }

    // Lock driver's ambulance row
    const ambRes = await client.query<LockedAmbulanceRow>(
      `SELECT
         id,
         driver_id,
         plate_number,
         ambulance_type,
         status,
         is_verified,
         ST_Y(current_location::geometry) AS lat,
         ST_X(current_location::geometry) AS lng
       FROM ambulances
       WHERE driver_id = $1
       FOR UPDATE`,
      [driverId]
    );

    const ambulance = ambRes.rows[0];
    if (!ambulance) {
      await client.query('ROLLBACK');
      res.status(404).json({ error: 'No ambulance registered for this driver' });
      return;
    }

    if (!ambulance.is_verified || ambulance.status !== 'AVAILABLE') {
      await client.query('ROLLBACK');
      res.status(409).json({ error: 'Ambulance is not verified or not available' });
      return;
    }

    await client.query(
      `UPDATE incidents
       SET status = 'ACCEPTED', ambulance_id = $1
       WHERE id = $2`,
      [ambulance.id, incidentId]
    );

    await client.query(
      `UPDATE ambulances
       SET status = 'DISPATCHED'
       WHERE id = $1`,
      [ambulance.id]
    );

    await client.query('COMMIT');

    // Compute traffic-aware route from ambulance GPS to accident GPS
    const origin = {
      lat: ambulance.lat ?? lockedIncident.lat,
      lng: ambulance.lng ?? lockedIncident.lng,
    };
    const destination = {
      lat: lockedIncident.lat,
      lng: lockedIncident.lng,
    };

    const route = await computeTrafficAwareRoute(origin, destination);

    // Persist route_polyline (and PostGIS LineString corridor if >= 2 points)
    if (route.coordinates.length >= 2) {
      const wktPoints = route.coordinates.map((pt) => `${pt.lng} ${pt.lat}`).join(', ');
      await pool.query(
        `UPDATE incidents
         SET route_polyline = $1,
             route_corridor = ST_GeogFromText($2)
         WHERE id = $3`,
        [route.encodedPolyline, `SRID=4326;LINESTRING(${wktPoints})`, incidentId]
      );
    } else {
      await pool.query(
        `UPDATE incidents SET route_polyline = $1 WHERE id = $2`,
        [route.encodedPolyline, incidentId]
      );
    }

    // Trigger Police Green Corridor alerts within 500m of route
    await notifyPoliceCorridor({
      incidentId,
      incidentCode: lockedIncident.incident_code,
      status: 'ACCEPTED',
      severity: lockedIncident.severity,
      plateNumber: ambulance.plate_number,
      encodedPolyline: route.encodedPolyline,
      coordinates: route.coordinates,
      totalEtaSeconds: route.etaSeconds,
    });

    // Emit Socket.io notifications
    const io = getIoInstance();
    if (io) {
      io.to(`user:${lockedIncident.reporter_id}`).emit('incident:accepted', {
        incidentId,
        incidentCode: lockedIncident.incident_code,
        status: 'ACCEPTED',
        ambulance: {
          id: ambulance.id,
          driverId: ambulance.driver_id,
          plateNumber: ambulance.plate_number,
          ambulanceType: ambulance.ambulance_type,
        },
        route,
      });

      const notifiedDrivers = getNotifiedDrivers(incidentId);
      for (const otherDriverId of notifiedDrivers) {
        if (otherDriverId !== driverId) {
          io.to(`user:${otherDriverId}`).emit('incident:taken', {
            incidentId,
            incidentCode: lockedIncident.incident_code,
          });
        }
      }
      clearNotifiedDrivers(incidentId);
    }

    res.status(200).json({
      incident: {
        id: incidentId,
        incidentCode: lockedIncident.incident_code,
        status: 'ACCEPTED',
        ambulanceId: ambulance.id,
        routePolyline: route.encodedPolyline,
      },
      ambulance: {
        id: ambulance.id,
        plateNumber: ambulance.plate_number,
        ambulanceType: ambulance.ambulance_type,
        status: 'DISPATCHED',
      },
      route,
    });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('[acceptIncident] Error:', err);
    res.status(500).json({ error: 'Failed to accept emergency incident' });
  } finally {
    client.release();
  }
}

interface NearestHospitalRow {
  id: string;
  admin_id: string;
  name: string;
  available_beds: number;
  specialties: string[];
  lat: number;
  lng: number;
  distance_meters: number;
}

const pickupBodySchema = z
  .object({
    hospitalId: z.string().optional(),
    hospitalName: z.string().optional(),
    hospitalLat: z.number().min(-90).max(90).optional(),
    hospitalLng: z.number().min(-180).max(180).optional(),
  })
  .optional()
  .default({});

export async function pickupPatient(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  if (!req.user) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  const parsedId = incidentIdParamSchema.safeParse(req.params.id);
  if (!parsedId.success) {
    res.status(400).json({ error: 'Invalid incident ID format' });
    return;
  }
  const incidentId = parsedId.data;
  const driverId = req.user.userId;
  const bodyParsed = pickupBodySchema.safeParse(req.body ?? {});
  const selectedHosp = bodyParsed.success ? bodyParsed.data : {};

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const incidentRes = await client.query<{
      id: string;
      incident_code: string;
      reporter_id: string;
      severity: IncidentSeverity;
      incident_type: string;
      status: string;
      ambulance_id: string | null;
      plate_number: string | null;
      driver_id: string | null;
      lat: number;
      lng: number;
    }>(
      `SELECT
         i.id,
         i.incident_code,
         i.reporter_id,
         i.severity,
         i.incident_type,
         i.status,
         i.ambulance_id,
         a.plate_number,
         a.driver_id,
         ST_Y(i.accident_location::geometry) AS lat,
         ST_X(i.accident_location::geometry) AS lng
       FROM incidents i
       LEFT JOIN ambulances a ON a.id = i.ambulance_id
       WHERE i.id = $1
       FOR UPDATE OF i`,
      [incidentId]
    );

    const incident = incidentRes.rows[0];
    if (!incident) {
      await client.query('ROLLBACK');
      res.status(404).json({ error: 'Incident not found' });
      return;
    }

    if (incident.driver_id !== driverId) {
      await client.query('ROLLBACK');
      res.status(403).json({ error: 'Only the assigned driver can mark patient pickup' });
      return;
    }

    if (incident.status !== 'ACCEPTED') {
      await client.query('ROLLBACK');
      res.status(409).json({ error: `Cannot mark pickup when status is ${incident.status}` });
      return;
    }

    let hospital: NearestHospitalRow | undefined;
    let fallbackRealHospital: {
      id: string;
      name: string;
      lat: number;
      lng: number;
    } | null = null;

    const isUuid =
      typeof selectedHosp.hospitalId === 'string' &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        selectedHosp.hospitalId
      );

    if (isUuid && selectedHosp.hospitalId) {
      const chosenRes = await client.query<NearestHospitalRow>(
        `SELECT
           id, admin_id, name, available_beds, specialties,
           ST_Y(location::geometry) AS lat,
           ST_X(location::geometry) AS lng,
           ST_Distance(location, ST_SetSRID(ST_MakePoint($2, $1), 4326)::geography) AS distance_meters
         FROM hospitals
         WHERE id = $3`,
        [incident.lat, incident.lng, selectedHosp.hospitalId]
      );
      hospital = chosenRes.rows[0];
    } else if (
      selectedHosp.hospitalLat !== undefined &&
      selectedHosp.hospitalLng !== undefined &&
      selectedHosp.hospitalName
    ) {
      fallbackRealHospital = {
        id: selectedHosp.hospitalId ?? `custom-${Date.now()}`,
        name: selectedHosp.hospitalName,
        lat: selectedHosp.hospitalLat,
        lng: selectedHosp.hospitalLng,
      };
    }

    if (!hospital && !fallbackRealHospital) {
      // Find nearest open hospital with available_beds > 0 (prioritizing Trauma/ALS for CRITICAL)
      const hospRes = await client.query<NearestHospitalRow>(
        `SELECT
           id,
           admin_id,
           name,
           available_beds,
           specialties,
           ST_Y(location::geometry) AS lat,
           ST_X(location::geometry) AS lng,
           ST_Distance(
             location,
             ST_SetSRID(ST_MakePoint($2, $1), 4326)::geography
           ) AS distance_meters
         FROM hospitals
         WHERE is_open = TRUE
           AND available_beds > 0
         ORDER BY
           CASE
             WHEN $3 = 'CRITICAL' AND ('Trauma' = ANY(specialties) OR 'ALS' = ANY(specialties))
             THEN 0
             ELSE 1
           END ASC,
           distance_meters ASC
         LIMIT 1`,
        [incident.lat, incident.lng, incident.severity]
      );
      hospital = hospRes.rows[0];
    }

    if (!hospital && !fallbackRealHospital) {
      const realHospitals = await findNearbyRealHospitals(
        incident.lat,
        incident.lng,
        25_000,
        5
      );
      if (realHospitals.length === 0) {
        await client.query('ROLLBACK');
        res.status(404).json({ error: 'No open hospitals found nearby' });
        return;
      }
      const nearestReal = realHospitals[0];
      fallbackRealHospital = {
        id: nearestReal.id,
        name: nearestReal.name,
        lat: nearestReal.lat,
        lng: nearestReal.lng,
      };
    }

    const destCoords = hospital
      ? { lat: hospital.lat, lng: hospital.lng }
      : { lat: fallbackRealHospital!.lat, lng: fallbackRealHospital!.lng };
    const destName = hospital ? hospital.name : fallbackRealHospital!.name;
    const destId = hospital ? hospital.id : fallbackRealHospital!.id;

    await client.query(
      `UPDATE incidents
       SET status = 'PATIENT_PICKED',
           hospital_id = $1,
           selected_hospital_name = $2,
           selected_hospital_location = ST_SetSRID(ST_MakePoint($4, $3), 4326)::geography
       WHERE id = $5`,
      [hospital ? hospital.id : null, destName, destCoords.lat, destCoords.lng, incidentId]
    );

    await client.query(
      `UPDATE ambulances
       SET status = 'BUSY'
       WHERE id = $1`,
      [incident.ambulance_id]
    );

    await client.query('COMMIT');

    // Compute fresh TRAFFIC_AWARE route from accident site to selected hospital
    const route = await computeTrafficAwareRoute(
      { lat: incident.lat, lng: incident.lng },
      destCoords
    );

    if (route.coordinates.length >= 2) {
      const wktPoints = route.coordinates.map((pt) => `${pt.lng} ${pt.lat}`).join(', ');
      await pool.query(
        `UPDATE incidents
         SET route_polyline = $1,
             route_corridor = ST_GeogFromText($2)
         WHERE id = $3`,
        [route.encodedPolyline, `SRID=4326;LINESTRING(${wktPoints})`, incidentId]
      );
    } else {
      await pool.query(
        `UPDATE incidents SET route_polyline = $1 WHERE id = $2`,
        [route.encodedPolyline, incidentId]
      );
    }

    // Trigger Police Green Corridor alerts for hospital leg
    await notifyPoliceCorridor({
      incidentId,
      incidentCode: incident.incident_code,
      status: 'PATIENT_PICKED',
      severity: incident.severity,
      plateNumber: incident.plate_number ?? 'AMBULANCE',
      encodedPolyline: route.encodedPolyline,
      coordinates: route.coordinates,
      totalEtaSeconds: route.etaSeconds,
    });

    const io = getIoInstance();
    if (io) {
      if (hospital) {
        io.to(`user:${hospital.admin_id}`).emit('hospital:incoming_patient', {
          incidentId,
          incidentCode: incident.incident_code,
          severity: incident.severity,
          incidentType: incident.incident_type,
          ambulancePlateNumber: incident.plate_number,
          etaSeconds: route.etaSeconds,
          distanceMeters: route.distanceMeters,
          route,
        });
      }

      io.to(`user:${incident.reporter_id}`).emit('incident:status_updated', {
        incidentId,
        incidentCode: incident.incident_code,
        status: 'PATIENT_PICKED',
        hospital: {
          id: destId,
          name: destName,
        },
        route,
      });
    }

    res.status(200).json({
      incident: {
        id: incidentId,
        incidentCode: incident.incident_code,
        status: 'PATIENT_PICKED',
        hospitalId: hospital ? hospital.id : null,
        routePolyline: route.encodedPolyline,
      },
      hospital: {
        id: destId,
        name: destName,
        availableBeds: hospital?.available_beds ?? null,
        specialties: hospital?.specialties ?? ['Emergency'],
        lat: destCoords.lat,
        lng: destCoords.lng,
      },
      route,
    });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('[pickupPatient] Error:', err);
    res.status(500).json({ error: 'Failed to process patient pickup' });
  } finally {
    client.release();
  }
}

export async function completeIncident(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  if (!req.user) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  const parsedId = incidentIdParamSchema.safeParse(req.params.id);
  if (!parsedId.success) {
    res.status(400).json({ error: 'Invalid incident ID format' });
    return;
  }
  const incidentId = parsedId.data;
  const driverId = req.user.userId;

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const incidentRes = await client.query<{
      id: string;
      incident_code: string;
      reporter_id: string;
      status: string;
      ambulance_id: string | null;
      hospital_admin_id: string | null;
      driver_id: string | null;
    }>(
      `SELECT
         i.id,
         i.incident_code,
         i.reporter_id,
         i.status,
         i.ambulance_id,
         h.admin_id AS hospital_admin_id,
         a.driver_id
       FROM incidents i
       LEFT JOIN ambulances a ON a.id = i.ambulance_id
       LEFT JOIN hospitals h ON h.id = i.hospital_id
       WHERE i.id = $1
       FOR UPDATE OF i`,
      [incidentId]
    );

    const incident = incidentRes.rows[0];
    if (!incident) {
      await client.query('ROLLBACK');
      res.status(404).json({ error: 'Incident not found' });
      return;
    }

    if (incident.driver_id !== driverId) {
      await client.query('ROLLBACK');
      res.status(403).json({ error: 'Only the assigned driver can complete this trip' });
      return;
    }

    if (incident.status !== 'PATIENT_PICKED' && incident.status !== 'ACCEPTED') {
      await client.query('ROLLBACK');
      res.status(409).json({ error: `Cannot complete incident in status ${incident.status}` });
      return;
    }

    await client.query(
      `UPDATE incidents SET status = 'COMPLETED' WHERE id = $1`,
      [incidentId]
    );

    if (incident.ambulance_id) {
      await client.query(
        `UPDATE ambulances SET status = 'AVAILABLE' WHERE id = $1`,
        [incident.ambulance_id]
      );
    }

    await client.query('COMMIT');

    const io = getIoInstance();
    if (io) {
      const payload = {
        incidentId,
        incidentCode: incident.incident_code,
        status: 'COMPLETED',
      };
      io.to(`user:${incident.reporter_id}`).emit('incident:completed', payload);
      if (incident.hospital_admin_id) {
        io.to(`user:${incident.hospital_admin_id}`).emit('incident:completed', payload);
      }
    }

    res.status(200).json({
      incident: {
        id: incidentId,
        incidentCode: incident.incident_code,
        status: 'COMPLETED',
      },
      ambulanceStatus: 'AVAILABLE',
    });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('[completeIncident] Error:', err);
    res.status(500).json({ error: 'Failed to complete incident' });
  } finally {
    client.release();
  }
}

export async function getActiveIncidents(
  _req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  try {
    const result = await pool.query<{
      id: string;
      incident_code: string;
      reporter_id: string;
      ambulance_id: string | null;
      hospital_id: string | null;
      severity: IncidentSeverity;
      incident_type: string;
      status: string;
      route_polyline: string | null;
      witness_count: number;
      created_at: string;
      lat: number;
      lng: number;
      driver_name: string | null;
      driver_phone: string | null;
      plate_number: string | null;
      ambulance_type: 'ALS' | 'BLS' | null;
      hospital_name: string | null;
      hospital_lat: number | null;
      hospital_lng: number | null;
      distance_km: number | null;
    }>(
      `SELECT
         i.id,
         i.incident_code,
         i.reporter_id,
         i.ambulance_id,
         i.hospital_id,
         i.severity,
         i.incident_type,
         i.status,
         i.route_polyline,
         i.witness_count,
         i.created_at,
         ST_Y(i.accident_location::geometry) AS lat,
         ST_X(i.accident_location::geometry) AS lng,
         du.name AS driver_name,
         du.phone AS driver_phone,
         a.plate_number,
         a.ambulance_type,
         COALESCE(h.name, i.selected_hospital_name) AS hospital_name,
         COALESCE(ST_Y(h.location::geometry), ST_Y(i.selected_hospital_location::geometry)) AS hospital_lat,
         COALESCE(ST_X(h.location::geometry), ST_X(i.selected_hospital_location::geometry)) AS hospital_lng,
         CASE
           WHEN i.route_corridor IS NOT NULL
             THEN ROUND((ST_Length(i.route_corridor) / 1000.0)::numeric, 2)::double precision
           ELSE NULL
         END AS distance_km
       FROM incidents i
       LEFT JOIN ambulances a ON a.id = i.ambulance_id
       LEFT JOIN users du ON du.id = a.driver_id
       LEFT JOIN hospitals h ON h.id = i.hospital_id
       WHERE i.status IN ('REPORTED', 'ACCEPTED', 'PATIENT_PICKED')
       ORDER BY i.created_at DESC
       LIMIT 10`
    );

    const incidents = result.rows.map((row) => ({
      ...row,
      route_coordinates: row.route_polyline ? decodePolyline(row.route_polyline) : [],
    }));

    res.status(200).json({ incidents });
  } catch (err) {
    console.error('[getActiveIncidents] Error:', err);
    res.status(500).json({ error: 'Failed to fetch active incidents' });
  }
}
