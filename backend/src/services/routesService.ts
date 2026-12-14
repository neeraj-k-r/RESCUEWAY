import { env } from '../config/env';
import type { LatLng } from '../types';

export interface ComputedRouteResult {
  encodedPolyline: string;
  durationSeconds: number;
  distanceMeters: number;
}

/**
 * Placeholder service for Phase 2 Google Maps Routes API (`computeRoutes` with `TRAFFIC_AWARE`).
 */
export async function computeTrafficAwareRoute(
  _origin: LatLng,
  _destination: LatLng
): Promise<ComputedRouteResult> {
  if (!env.GOOGLE_MAPS_API_KEY) {
    throw new Error('GOOGLE_MAPS_API_KEY is not configured');
  }
  throw new Error('Routes API integration will be wired in Phase 2');
}
