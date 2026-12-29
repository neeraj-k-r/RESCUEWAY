import { env } from '../config/env';

export interface RealHospitalPlace {
  id: string;
  name: string;
  address: string;
  phone: string | null;
  lat: number;
  lng: number;
  distance_meters: number;
  available_beds: number | null;
  is_open: boolean;
  is_partner: boolean;
  specialties: string[];
}

interface TomTomSearchResponse {
  results?: Array<{
    id?: string;
    dist?: number;
    poi?: {
      name?: string;
      phone?: string;
      categories?: string[];
    };
    address?: {
      freeformAddress?: string;
    };
    position?: {
      lat: number;
      lon: number;
    };
  }>;
}

/**
 * Queries TomTom Search API for real-world hospitals near (lat, lng).
 */
export async function findNearbyRealHospitals(
  lat: number,
  lng: number,
  radiusMeters = 50000,
  limit = 50
): Promise<RealHospitalPlace[]> {
  if (!env.TOMTOM_API_KEY || env.TOMTOM_API_KEY.trim().length === 0) {
    return [];
  }

  try {
    const key = encodeURIComponent(env.TOMTOM_API_KEY.trim());
    const url = `https://api.tomtom.com/search/2/categorySearch/hospital.json?lat=${lat}&lon=${lng}&radius=${radiusMeters}&limit=${limit}&key=${key}`;
    const res = await fetch(url);
    if (!res.ok) return [];

    const data = (await res.json()) as TomTomSearchResponse;
    return mapTomTomResults(data);
  } catch {
    return [];
  }
}

/**
 * Searches TomTom Places API for hospitals matching a text query (e.g. "TB Hospital").
 */
export async function searchRealHospitals(
  query: string,
  lat: number,
  lng: number,
  radiusMeters = 50000,
  limit = 15
): Promise<RealHospitalPlace[]> {
  if (!env.TOMTOM_API_KEY || env.TOMTOM_API_KEY.trim().length === 0) {
    return [];
  }

  try {
    const key = encodeURIComponent(env.TOMTOM_API_KEY.trim());
    const searchTerm = query.toLowerCase().includes('hospital')
      ? query
      : `${query} hospital`;
    const url = `https://api.tomtom.com/search/2/search/${encodeURIComponent(
      searchTerm
    )}.json?lat=${lat}&lon=${lng}&radius=${radiusMeters}&limit=${limit}&key=${key}`;
    const res = await fetch(url);
    if (!res.ok) return [];

    const data = (await res.json()) as TomTomSearchResponse;
    return mapTomTomResults(data);
  } catch {
    return [];
  }
}

function mapTomTomResults(data: TomTomSearchResponse): RealHospitalPlace[] {
  return (data.results ?? [])
    .filter((r) => r.position && r.poi?.name)
    .map((r) => ({
      id: `tomtom-${r.id ?? `${r.position!.lat}-${r.position!.lon}`}`,
      name: r.poi!.name!,
      address: r.address?.freeformAddress ?? 'Hospital',
      phone: r.poi?.phone ?? null,
      lat: r.position!.lat,
      lng: r.position!.lon,
      distance_meters: Math.round(r.dist ?? 0),
      available_beds: null,
      is_open: true,
      is_partner: false,
      specialties: r.poi?.categories ?? ['Emergency'],
    }));
}
