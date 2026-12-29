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
  radiusMeters = 15000,
  limit = 10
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
  } catch {
    return [];
  }
}
