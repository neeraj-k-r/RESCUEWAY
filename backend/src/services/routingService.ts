import { env } from '../config/env';
import type { LatLng } from '../types';

export type RoadCondition = 'CLEAR' | 'MODERATE' | 'HEAVY';

export interface TrafficAwareRoute {
  encodedPolyline: string;
  coordinates: LatLng[];
  etaSeconds: number;
  distanceMeters: number;
  distanceKm: number;
  trafficDelaySeconds: number;
  roadCondition: RoadCondition;
  roadConditionLabel: string;
  source: 'GOOGLE_ROUTES_API' | 'TOMTOM_TRAFFIC_AWARE' | 'OSRM_FREE' | 'FALLBACK';
}

function classifyRoadCondition(
  etaSeconds: number,
  trafficDelaySeconds: number
): { roadCondition: RoadCondition; roadConditionLabel: string } {
  const delayMins = Math.max(1, Math.round(trafficDelaySeconds / 60));
  const ratio = etaSeconds > 0 ? trafficDelaySeconds / etaSeconds : 0;

  if (trafficDelaySeconds <= 30 && ratio < 0.1) {
    return { roadCondition: 'CLEAR', roadConditionLabel: 'Clear Road • Smooth Flow' };
  }
  if (trafficDelaySeconds <= 150 && ratio < 0.28) {
    return {
      roadCondition: 'MODERATE',
      roadConditionLabel: `Moderate Traffic • +${delayMins}m delay`,
    };
  }
  return {
    roadCondition: 'HEAVY',
    roadConditionLabel: `Heavy Congestion • +${delayMins}m delay`,
  };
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

interface TomTomRouteResponse {
  routes?: Array<{
    summary?: {
      lengthInMeters?: number;
      travelTimeInSeconds?: number;
      trafficDelayInSeconds?: number;
    };
    legs?: Array<{
      points?: Array<{ latitude: number; longitude: number }>;
    }>;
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
 * Encodes { lat, lng }[] into a standard 1e5 Encoded Polyline string.
 */
export function encodePolyline(points: LatLng[]): string {
  let encoded = '';
  let prevLat = 0;
  let prevLng = 0;

  const encodeValue = (v: number) => {
    let val = v < 0 ? ~(v << 1) : v << 1;
    while (val >= 0x20) {
      encoded += String.fromCharCode((0x20 | (val & 0x1f)) + 63);
      val >>= 5;
    }
    encoded += String.fromCharCode(val + 63);
  };

  for (const pt of points) {
    const lat = Math.round(pt.lat * 1e5);
    const lng = Math.round(pt.lng * 1e5);
    encodeValue(lat - prevLat);
    encodeValue(lng - prevLng);
    prevLat = lat;
    prevLng = lng;
  }

  return encoded;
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

async function computeTomTomRoute(
  origin: LatLng,
  destination: LatLng
): Promise<TrafficAwareRoute | null> {
  if (!env.TOMTOM_API_KEY || env.TOMTOM_API_KEY.trim().length === 0) return null;

  try {
    const url = `https://api.tomtom.com/routing/1/calculateRoute/${origin.lat},${origin.lng}:${destination.lat},${destination.lng}/json?traffic=true&routeType=fastest&travelMode=car&key=${encodeURIComponent(env.TOMTOM_API_KEY.trim())}`;
    const res = await fetch(url);
    if (!res.ok) return null;

    const data = (await res.json()) as TomTomRouteResponse;
    const route = data.routes?.[0];
    const rawPoints = route?.legs?.flatMap((leg) => leg.points ?? []) ?? [];
    if (rawPoints.length < 2) return null;

    const coordinates: LatLng[] = rawPoints.map((p) => ({
      lat: p.latitude,
      lng: p.longitude,
    }));

    const etaSeconds = Math.max(15, Math.round(route?.summary?.travelTimeInSeconds ?? 0));
    const distanceMeters = Math.round(route?.summary?.lengthInMeters ?? 0);
    const trafficDelaySeconds = Math.max(
      0,
      Math.round(route?.summary?.trafficDelayInSeconds ?? 0)
    );
    const { roadCondition, roadConditionLabel } = classifyRoadCondition(
      etaSeconds,
      trafficDelaySeconds
    );

    return {
      encodedPolyline: encodePolyline(coordinates),
      coordinates,
      etaSeconds,
      distanceMeters,
      distanceKm: Number((distanceMeters / 1000).toFixed(2)),
      trafficDelaySeconds,
      roadCondition,
      roadConditionLabel,
      source: 'TOMTOM_TRAFFIC_AWARE',
    };
  } catch {
    return null;
  }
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

    const etaSeconds = Math.max(15, Math.round(route.duration ?? 0));
    const distanceMeters = Math.round(route.distance ?? 0);
    return {
      encodedPolyline: route.geometry,
      coordinates: decodePolyline(route.geometry),
      etaSeconds,
      distanceMeters,
      distanceKm: Number((distanceMeters / 1000).toFixed(2)),
      trafficDelaySeconds: 0,
      roadCondition: 'CLEAR',
      roadConditionLabel: 'Clear Road • Standard Flow',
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
  // 1. TomTom Traffic-Aware Routing API if configured
  const tomtomRoute = await computeTomTomRoute(origin, destination);
  if (tomtomRoute) {
    return tomtomRoute;
  }

  // 2. Google Maps Routes API if configured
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
        const safeEta = Number.isNaN(etaSeconds) ? 0 : etaSeconds;
        const distanceMeters = route.distanceMeters ?? 0;
        return {
          encodedPolyline: route.polyline.encodedPolyline,
          coordinates: decodePolyline(route.polyline.encodedPolyline),
          etaSeconds: safeEta,
          distanceMeters,
          distanceKm: Number((distanceMeters / 1000).toFixed(2)),
          trafficDelaySeconds: 0,
          roadCondition: 'CLEAR',
          roadConditionLabel: 'Traffic-Aware Route',
          source: 'GOOGLE_ROUTES_API',
        };
      }
    }
  }

  // 3. Free road-following routing via OSRM
  const osrmRoute = await computeOsrmRoute(origin, destination);
  if (osrmRoute) {
    return osrmRoute;
  }

  // 4. Offline straight-line fallback
  const distanceMeters = Math.round(haversineMeters(origin, destination));
  const etaSeconds = Math.max(30, Math.round(distanceMeters / 11));
  return {
    encodedPolyline: '',
    coordinates: [origin, destination],
    etaSeconds,
    distanceMeters,
    distanceKm: Number((distanceMeters / 1000).toFixed(2)),
    trafficDelaySeconds: 0,
    roadCondition: 'CLEAR',
    roadConditionLabel: 'Direct Estimate',
    source: 'FALLBACK',
  };
}
