import {
  booleanPointInPolygon,
  buffer,
  distance,
  lineSliceAlong,
  lineString,
  nearestPointOnLine,
  point,
} from '@turf/turf';
import { pool } from '../config/db';
import { getIoInstance } from '../sockets/ioRegistry';
import { locationCache } from './locationCache';
import { decodePolyline } from './routingService';

interface ActiveDriverIncidentRow {
  incident_id: string;
  incident_code: string;
  plate_number: string;
  route_polyline: string | null;
}

// Tracks which citizen userIds currently have an active yield alert per incident
const activeAlertedCommuters = new Map<string, Set<string>>();

/**
 * Slices a 1.2 km forward segment along the active incident's route_polyline
 * ahead of the ambulance's current GPS, creates a 60m-wide corridor buffer (30m radius),
 * and emits `commuter:yield_alert` / `commuter:yield_clear` to online CITIZENs with commuter_mode = true.
 */
export async function evaluateForwardYieldGeofence(
  driverId: string,
  ambulanceLat: number,
  ambulanceLng: number
): Promise<void> {
  const io = getIoInstance();
  if (!io) return;

  const activeRes = await pool.query<ActiveDriverIncidentRow>(
    `SELECT
       i.id AS incident_id,
       i.incident_code,
       a.plate_number,
       i.route_polyline
     FROM incidents i
     JOIN ambulances a ON a.id = i.ambulance_id
     WHERE a.driver_id = $1
       AND i.status IN ('ACCEPTED', 'PATIENT_PICKED')
     ORDER BY i.created_at DESC
     LIMIT 1`,
    [driverId]
  );

  const activeIncident = activeRes.rows[0];
  if (!activeIncident?.route_polyline) {
    return;
  }

  const decoded = decodePolyline(activeIncident.route_polyline);
  if (decoded.length < 2) {
    return;
  }

  const lineCoords = decoded.map((pt) => [pt.lng, pt.lat] as [number, number]);
  const routeLine = lineString(lineCoords);
  const ambulancePt = point([ambulanceLng, ambulanceLat]);

  const snapped = nearestPointOnLine(routeLine, ambulancePt, { units: 'kilometers' });
  const startKm = snapped.properties.location ?? 0;
  const forwardSegment = lineSliceAlong(routeLine, startKm, startKm + 1.2, {
    units: 'kilometers',
  });

  if (forwardSegment.geometry.coordinates.length < 2) {
    return;
  }

  // 60-meter wide corridor buffer = 30m (0.03 km) radius on each side
  const corridorPolygon = buffer(forwardSegment, 0.03, { units: 'kilometers' });
  if (!corridorPolygon) {
    return;
  }

  // Query online CITIZENs with commuter_mode = true
  const commuterRes = await pool.query<{ id: string }>(
    `SELECT id FROM users WHERE role = 'CITIZEN' AND is_online = TRUE AND commuter_mode = TRUE`
  );
  const commuterIds = new Set(commuterRes.rows.map((r) => r.id));

  const previouslyAlerted =
    activeAlertedCommuters.get(activeIncident.incident_id) ?? new Set<string>();
  const currentlyInside = new Set<string>();

  for (const entry of locationCache.getAll()) {
    if (entry.role !== 'CITIZEN' || !commuterIds.has(entry.userId)) {
      continue;
    }

    const citizenPt = point([entry.lng, entry.lat]);
    const isInside = booleanPointInPolygon(citizenPt, corridorPolygon);

    if (isInside) {
      currentlyInside.add(entry.userId);
      const distanceMeters = Math.round(
        distance(ambulancePt, citizenPt, { units: 'meters' })
      );

      io.to(`user:${entry.userId}`).emit('commuter:yield_alert', {
        incidentId: activeIncident.incident_id,
        incidentCode: activeIncident.incident_code,
        ambulancePlate: activeIncident.plate_number,
        distanceMeters,
      });
    } else if (previouslyAlerted.has(entry.userId)) {
      io.to(`user:${entry.userId}`).emit('commuter:yield_clear', {
        incidentId: activeIncident.incident_id,
        incidentCode: activeIncident.incident_code,
      });
    }
  }

  // Also clear any previously alerted commuters who went offline
  for (const prevUserId of previouslyAlerted) {
    if (!currentlyInside.has(prevUserId) && !locationCache.get(prevUserId)) {
      io.to(`user:${prevUserId}`).emit('commuter:yield_clear', {
        incidentId: activeIncident.incident_id,
        incidentCode: activeIncident.incident_code,
      });
    }
  }

  activeAlertedCommuters.set(activeIncident.incident_id, currentlyInside);
}
