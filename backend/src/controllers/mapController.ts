import { Request, Response } from 'express';
import { z } from 'zod';
import { pool } from '../config/db';
import { findNearbyRealHospitals, searchRealHospitals } from '../services/placesService';

const nearbyQuerySchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  radiusKm: z.coerce.number().positive().max(100).optional().default(25),
});

const searchHospitalsSchema = z.object({
  q: z.string().trim().min(1, 'Search query q is required').max(100),
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
});

export async function getNearbyEntities(req: Request, res: Response): Promise<void> {
  const parsed = nearbyQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Invalid query parameters. Required: lat, lng; optional: radiusKm',
      details: parsed.error.flatten().fieldErrors,
    });
    return;
  }

  const { lat, lng, radiusKm } = parsed.data;
  const radiusMeters = radiusKm * 1000;

  try {
    const [ambulancesResult, dbHospitalsResult, realHospitals] = await Promise.all([
      pool.query(
        `SELECT
           a.id,
           a.driver_id,
           u.name AS driver_name,
           a.plate_number,
           a.ambulance_type,
           a.status,
           a.is_verified,
           ST_Y(a.current_location::geometry) AS lat,
           ST_X(a.current_location::geometry) AS lng,
           ROUND(
             ST_Distance(
               a.current_location,
               ST_SetSRID(ST_MakePoint($2, $1), 4326)::geography
             )::numeric,
             1
           ) AS distance_meters
         FROM ambulances a
         JOIN users u ON u.id = a.driver_id
         WHERE a.current_location IS NOT NULL
           AND a.is_verified = TRUE
           AND a.status IN ('AVAILABLE', 'DISPATCHED', 'BUSY')
           AND ST_DWithin(
             a.current_location,
             ST_SetSRID(ST_MakePoint($2, $1), 4326)::geography,
             $3
           )
         ORDER BY distance_meters ASC`,
        [lat, lng, radiusMeters]
      ),
      pool.query(
        `SELECT
           h.id,
           h.name,
           h.specialties,
           h.available_beds,
           h.is_open,
           ST_Y(h.location::geometry) AS lat,
           ST_X(h.location::geometry) AS lng,
           ROUND(
             ST_Distance(
               h.location,
               ST_SetSRID(ST_MakePoint($2, $1), 4326)::geography
             )::numeric,
             1
           ) AS distance_meters
         FROM hospitals h
         WHERE h.is_open = TRUE
           AND ST_DWithin(
             h.location,
             ST_SetSRID(ST_MakePoint($2, $1), 4326)::geography,
             $3
           )
         ORDER BY distance_meters ASC`,
        [lat, lng, radiusMeters]
      ),
      findNearbyRealHospitals(lat, lng, radiusMeters, 25),
    ]);

    const partnerHospitals = dbHospitalsResult.rows.map((h) => ({
      ...h,
      address: 'RescueWay Verified Trauma Partner',
      phone: null,
      is_partner: true,
    }));

    const partnerNames = new Set(
      partnerHospitals.map((h) => String(h.name).toLowerCase().trim())
    );
    const mergedHospitals = [
      ...partnerHospitals,
      ...realHospitals.filter((rh) => !partnerNames.has(rh.name.toLowerCase().trim())),
    ].sort((a, b) => Number(a.distance_meters) - Number(b.distance_meters));

    res.status(200).json({
      center: { lat, lng },
      radiusKm,
      ambulances: ambulancesResult.rows,
      hospitals: mergedHospitals,
    });
  } catch (err) {
    console.error('[getNearbyEntities] PostGIS query error:', err);
    res.status(500).json({ error: 'Failed to query nearby emergency entities' });
  }
}

export async function searchHospitals(req: Request, res: Response): Promise<void> {
  const parsed = searchHospitalsSchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Invalid search query. Required: q, lat, lng',
      details: parsed.error.flatten().fieldErrors,
    });
    return;
  }

  const { q, lat, lng } = parsed.data;

  try {
    const [dbRes, realResults] = await Promise.all([
      pool.query(
        `SELECT
           h.id,
           h.name,
           h.specialties,
           h.available_beds,
           h.is_open,
           ST_Y(h.location::geometry) AS lat,
           ST_X(h.location::geometry) AS lng,
           ROUND(
             ST_Distance(
               h.location,
               ST_SetSRID(ST_MakePoint($2, $1), 4326)::geography
             )::numeric,
             1
           ) AS distance_meters
         FROM hospitals h
         WHERE h.is_open = TRUE
           AND h.name ILIKE $3
         ORDER BY distance_meters ASC
         LIMIT 10`,
        [lat, lng, `%${q}%`]
      ),
      searchRealHospitals(q, lat, lng, 50_000, 15),
    ]);

    const partnerHospitals = dbRes.rows.map((h) => ({
      ...h,
      address: 'RescueWay Verified Trauma Partner',
      phone: null,
      is_partner: true,
    }));

    const partnerNames = new Set(
      partnerHospitals.map((h) => String(h.name).toLowerCase().trim())
    );
    const hospitals = [
      ...partnerHospitals,
      ...realResults.filter((rh) => !partnerNames.has(rh.name.toLowerCase().trim())),
    ].sort((a, b) => Number(a.distance_meters) - Number(b.distance_meters));

    res.status(200).json({ hospitals });
  } catch (err) {
    console.error('[searchHospitals] Error:', err);
    res.status(500).json({ error: 'Failed to search hospitals' });
  }
}
