import { pool } from '../config/db';
import { getIoInstance } from '../sockets/ioRegistry';
import type { IncidentSeverity } from '../types';

export interface DispatchTargetIncident {
  id: string;
  incidentCode: string;
  lat: number;
  lng: number;
  severity: IncidentSeverity;
  incidentType: string;
}

interface CandidateAmbulanceRow {
  ambulance_id: string;
  driver_id: string;
  plate_number: string;
  ambulance_type: 'ALS' | 'BLS';
  distance_meters: number;
}

const INITIAL_RADIUS_METERS = 10_000; // 10 km
const EXPANDED_RADIUS_METERS = 25_000; // 25 km
const FALLBACK_DELAY_MS = 20_000; // 20 seconds

const notifiedDriversByIncident = new Map<string, Set<string>>();

export function getNotifiedDrivers(incidentId: string): string[] {
  return Array.from(notifiedDriversByIncident.get(incidentId) ?? []);
}

export function clearNotifiedDrivers(incidentId: string): void {
  notifiedDriversByIncident.delete(incidentId);
}

async function queryNearestAmbulances(
  lat: number,
  lng: number,
  radiusMeters: number,
  limit: number,
  excludeDriverIds: string[] = []
): Promise<CandidateAmbulanceRow[]> {
  const result = await pool.query<CandidateAmbulanceRow>(
    `SELECT
       a.id AS ambulance_id,
       a.driver_id,
       a.plate_number,
       a.ambulance_type,
       ST_Distance(
         a.current_location,
         ST_SetSRID(ST_MakePoint($2, $1), 4326)::geography
       ) AS distance_meters
     FROM ambulances a
     WHERE a.status = 'AVAILABLE'
       AND a.is_verified = TRUE
       AND a.current_location IS NOT NULL
       AND NOT (a.driver_id = ANY($5::uuid[]))
       AND ST_DWithin(
         a.current_location,
         ST_SetSRID(ST_MakePoint($2, $1), 4326)::geography,
         $3
       )
     ORDER BY distance_meters ASC
     LIMIT $4`,
    [lat, lng, radiusMeters, limit, excludeDriverIds]
  );
  return result.rows;
}

function emitDispatchRequests(
  incident: DispatchTargetIncident,
  candidates: CandidateAmbulanceRow[],
  countdownSeconds = 20
): void {
  const io = getIoInstance();
  if (!io) return;

  const expiresAt = Date.now() + countdownSeconds * 1000;

  for (const candidate of candidates) {
    const distanceKm = Number((candidate.distance_meters / 1000).toFixed(2));
    io.to(`user:${candidate.driver_id}`).emit('emergency:dispatch_request', {
      incidentId: incident.id,
      incidentCode: incident.incidentCode,
      severity: incident.severity,
      incidentType: incident.incidentType,
      location: {
        lat: incident.lat,
        lng: incident.lng,
      },
      distanceKm,
      ambulanceId: candidate.ambulance_id,
      expiresAt,
      countdownSeconds,
    });
  }
}

export async function dispatchNearestAmbulances(
  incident: DispatchTargetIncident
): Promise<{ notifiedDriverIds: string[] }> {
  const initialCandidates = await queryNearestAmbulances(
    incident.lat,
    incident.lng,
    INITIAL_RADIUS_METERS,
    3
  );

  const notifiedDriverIds = initialCandidates.map((c) => c.driver_id);
  notifiedDriversByIncident.set(incident.id, new Set(notifiedDriverIds));
  emitDispatchRequests(incident, initialCandidates, 20);

  // 20-second fallback timer: expand radius to 25 km if still REPORTED
  const timer = setTimeout(async () => {
    try {
      const statusCheck = await pool.query<{ status: string }>(
        'SELECT status FROM incidents WHERE id = $1',
        [incident.id]
      );

      if (statusCheck.rows[0]?.status !== 'REPORTED') {
        return;
      }

      const expandedCandidates = await queryNearestAmbulances(
        incident.lat,
        incident.lng,
        EXPANDED_RADIUS_METERS,
        5,
        notifiedDriverIds
      );

      if (expandedCandidates.length > 0) {
        const set = notifiedDriversByIncident.get(incident.id) ?? new Set<string>();
        for (const c of expandedCandidates) {
          set.add(c.driver_id);
        }
        notifiedDriversByIncident.set(incident.id, set);

        emitDispatchRequests(incident, expandedCandidates, 20);
        console.log(
          `[Dispatch] Fallback 25km triggered for ${incident.incidentCode}: notified ${expandedCandidates.length} additional driver(s)`
        );
      }
    } catch (err) {
      console.error('[Dispatch] Fallback timer error:', err);
    }
  }, FALLBACK_DELAY_MS);

  timer.unref();

  return { notifiedDriverIds };
}
