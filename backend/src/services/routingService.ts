import { env } from '../config/env';
import type { LatLng } from '../types';

export interface TrafficAwareRoute {
  encodedPolyline: string;
  coordinates: LatLng[];
  etaSeconds: number;
  distanceMeters: number;
  source: 'GOOGLE_ROUTES_API' | 'OSRM_FREE' | 'FALLBACK';
}

interface GoogleComputeRoutesResponse {
  routes?: Array<{
    duration?: string;
    distanceMeters?: number;
    polyline?: {
      encodedPolyline?: string;
    };
  }>;
}

interface OsrmRouteResponse {
  code?: string;
  routes?: Array<{
    duration?: number;
    distance?: number;
    geometry?: string;
  }>;
}

/**
 * Decodes a Google/OSRM Encoded Polyline (precision 1e5) into { lat, lng }[].
 */
export function decodePolyline(encoded: string): LatLng[] {
  const points: LatLng[] = [];
  let index = 0;
  let lat = 0;
  let lng = 0;

  while (index < encoded.length) {
    let shift = 0;
    let result = 0;
    let byte: number;

    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);

    const deltaLat = result & 1 ? ~(result >> 1) : result >> 1;
    lat += deltaLat;

    shift = 0;
    result = 0;
    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);

    const deltaLng = result & 1 ? ~(result >> 1) : result >> 1;
    lng += deltaLng;

    points.push({ lat: lat / 1e5, lng: lng / 1e5 });
  }

  return points;
}

function haversineMeters(a: LatLng, b: LatLng): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

async function computeOsrmRoute(
  origin: LatLng,
  destination: LatLng
): Promise<TrafficAwareRoute | null> {
  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${origin.lng},${origin.lat};${destination.lng},${destination.lat}?overview=full&geometries=polyline`;
    const res = await fetch(url);
    if (!res.ok) return null;

    const data = (await res.json()) as OsrmRouteResponse;
    const route = data.routes?.[0];
    if (data.code !== 'Ok' || !route?.geometry) return null;

    return {
      encodedPolyline: route.geometry,
      coordinates: decodePolyline(route.geometry),
      etaSeconds: Math.max(15, Math.round(route.duration ?? 0)),
      distanceMeters: Math.round(route.distance ?? 0),
      source: 'OSRM_FREE',
    };
  } catch {
    return null;
  }
}

export async function computeTrafficAwareRoute(
  origin: LatLng,
  destination: LatLng
): Promise<TrafficAwareRoute> {
  // 1. Use Google Maps Routes API if an API key is configured
  if (env.GOOGLE_MAPS_API_KEY && env.GOOGLE_MAPS_API_KEY.trim().length > 0) {
    const response = await fetch('https://routes.googleapis.com/directions/v2:computeRoutes', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': env.GOOGLE_MAPS_API_KEY,
        'X-Goog-FieldMask': 'routes.duration,routes.distanceMeters,routes.polyline.encodedPolyline',
      },
      body: JSON.stringify({
        origin: {
          location: {
            latLng: { latitude: origin.lat, longitude: origin.lng },
          },
        },
        destination: {
          location: {
            latLng: { latitude: destination.lat, longitude: destination.lng },
          },
        },
        travelMode: 'DRIVE',
        routingPreference: 'TRAFFIC_AWARE',
      }),
    });

    if (response.ok) {
      const data = (await response.json()) as GoogleComputeRoutesResponse;
      const route = data.routes?.[0];
      if (route?.polyline?.encodedPolyline) {
        const etaSeconds = route.duration ? Number.parseInt(route.duration.replace('s', ''), 10) : 0;
        return {
          encodedPolyline: route.polyline.encodedPolyline,
          coordinates: decodePolyline(route.polyline.encodedPolyline),
          etaSeconds: Number.isNaN(etaSeconds) ? 0 : etaSeconds,
          distanceMeters: route.distanceMeters ?? 0,
          source: 'GOOGLE_ROUTES_API',
        };
      }
    }
  }

  // 2. Free road-following routing via OSRM (no API key required)
  const osrmRoute = await computeOsrmRoute(origin, destination);
  if (osrmRoute) {
    return osrmRoute;
  }

  // 3. Offline straight-line fallback
  const distanceMeters = Math.round(haversineMeters(origin, destination));
  const etaSeconds = Math.max(30, Math.round(distanceMeters / 11));
  return {
    encodedPolyline: '',
    coordinates: [origin, destination],
    etaSeconds,
    distanceMeters,
    source: 'FALLBACK',
  };
}
