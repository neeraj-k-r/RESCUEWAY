import { pool } from '../config/db';
import { getIoInstance } from '../sockets/ioRegistry';
import type { IncidentSeverity, LatLng } from '../types';

export interface CorridorAlertPayload {
  incidentId: string;
  incidentCode: string;
  status: 'ACCEPTED' | 'PATIENT_PICKED';
  severity: IncidentSeverity;
  plateNumber: string;
  encodedPolyline: string;
  coordinates: LatLng[];
  totalEtaSeconds: number;
}

interface NearbyPoliceRow {
  id: string;
  name: string;
  distance_to_route_meters: number;
  route_fraction: number;
}

/**
 * Converts a route polyline into a PostGIS GEOGRAPHY(LineString, 4326),
 * queries all online POLICE users within 500m of the route, and emits `police:corridor_alert`.
 */
export async function notifyPoliceCorridor(
  payload: CorridorAlertPayload
): Promise<{ notifiedOfficerIds: string[] }> {
  if (payload.coordinates.length < 2) {
    return { notifiedOfficerIds: [] };
  }

  const wktPoints = payload.coordinates.map((pt) => `${pt.lng} ${pt.lat}`).join(', ');
  const lineWkt = `SRID=4326;LINESTRING(${wktPoints})`;

  const officersRes = await pool.query<NearbyPoliceRow>(
    `SELECT
       id,
       name,
       ROUND(
         ST_Distance(current_location, ST_GeogFromText($1))::numeric,
         1
       ) AS distance_to_route_meters,
       ST_LineLocatePoint(
         ST_GeogFromText($1)::geometry,
         current_location::geometry
       ) AS route_fraction
     FROM users
     WHERE role = 'POLICE'
       AND is_online = TRUE
       AND current_location IS NOT NULL
       AND ST_DWithin(
         current_location,
         ST_GeogFromText($1),
         500
       )`,
    [lineWkt]
  );

  const io = getIoInstance();
  const notifiedOfficerIds: string[] = [];

  if (io) {
    io.to('role:CITIZEN').emit('traffic:corridor_alert', {
      incidentId: payload.incidentId,
      incidentCode: payload.incidentCode,
      status: payload.status,
      severity: payload.severity,
      ambulancePlateNumber: payload.plateNumber,
      etaSeconds: payload.totalEtaSeconds,
    });
  }

  for (const officer of officersRes.rows) {
    notifiedOfficerIds.push(officer.id);
    const junctionEtaSeconds = Math.max(
      10,
      Math.round(payload.totalEtaSeconds * Math.max(0.05, officer.route_fraction))
    );

    if (io) {
      io.to(`user:${officer.id}`).emit('police:corridor_alert', {
        incidentId: payload.incidentId,
        incidentCode: payload.incidentCode,
        status: payload.status,
        severity: payload.severity,
        ambulancePlateNumber: payload.plateNumber,
        routePolyline: payload.encodedPolyline,
        coordinates: payload.coordinates,
        junctionEtaSeconds,
        distanceToRouteMeters: Number(officer.distance_to_route_meters),
      });
    }
  }

  return { notifiedOfficerIds };
}
