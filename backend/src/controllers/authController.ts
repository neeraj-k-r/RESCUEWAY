import { Request, Response } from 'express';
import { pool } from '../config/db';
import type {
  LoginInput,
  RegisterAuthorityInput,
  RegisterCitizenInput,
  RegisterDriverInput,
} from '../schemas/authSchemas';
import type { UserRole } from '../types';
import { signAuthToken } from '../utils/jwt';
import { hashPassword, verifyPassword } from '../utils/password';

interface DbUserRow {
  id: string;
  name: string;
  phone: string;
  password_hash?: string;
  role: UserRole;
  is_online: boolean;
  commuter_mode: boolean;
  updated_at: string;
}

function isPgUniqueError(err: unknown): boolean {
  return typeof err === 'object' && err !== null && (err as { code?: string }).code === '23505';
}

function formatUser(row: DbUserRow) {
  return {
    id: row.id,
    name: row.name,
    phone: row.phone,
    role: row.role,
    isOnline: row.is_online,
    commuterMode: row.commuter_mode,
    updatedAt: row.updated_at,
  };
}

export async function registerCitizen(req: Request, res: Response): Promise<void> {
  const { name, phone, password, commuterMode, lat, lng } = req.body as RegisterCitizenInput;
  const passwordHash = hashPassword(password);
  const hasCoords = lat !== undefined && lng !== undefined;

  try {
    const result = await pool.query<DbUserRow>(
      `INSERT INTO users (name, phone, password_hash, role, is_online, commuter_mode, current_location)
       VALUES (
         $1, $2, $3, 'CITIZEN', TRUE, $4,
         CASE WHEN $5::double precision IS NOT NULL AND $6::double precision IS NOT NULL
           THEN ST_SetSRID(ST_MakePoint($6, $5), 4326)::geography
           ELSE NULL
         END
       )
       RETURNING id, name, phone, role, is_online, commuter_mode, updated_at`,
      [name, phone, passwordHash, commuterMode, lat ?? null, lng ?? null]
    );

    const userRow = result.rows[0];
    const token = signAuthToken({
      userId: userRow.id,
      role: userRow.role,
      phone: userRow.phone,
    });

    res.status(201).json({
      token,
      user: formatUser(userRow),
      locationInitialized: hasCoords,
    });
  } catch (err) {
    if (isPgUniqueError(err)) {
      res.status(409).json({ error: 'Phone number is already registered' });
      return;
    }
    console.error('[registerCitizen] Error:', err);
    res.status(500).json({ error: 'Failed to register citizen' });
  }
}

export async function registerDriver(req: Request, res: Response): Promise<void> {
  const {
    name,
    phone,
    password,
    plateNumber,
    ambulanceType,
    licenseNumber,
    hospitalId,
    lat,
    lng,
  } = req.body as RegisterDriverInput;

  const passwordHash = hashPassword(password);
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const userResult = await client.query<DbUserRow>(
      `INSERT INTO users (name, phone, password_hash, role, is_online, commuter_mode, current_location)
       VALUES (
         $1, $2, $3, 'DRIVER', TRUE, FALSE,
         CASE WHEN $4::double precision IS NOT NULL AND $5::double precision IS NOT NULL
           THEN ST_SetSRID(ST_MakePoint($5, $4), 4326)::geography
           ELSE NULL
         END
       )
       RETURNING id, name, phone, role, is_online, commuter_mode, updated_at`,
      [name, phone, passwordHash, lat ?? null, lng ?? null]
    );

    const userRow = userResult.rows[0];

    const ambulanceResult = await client.query(
      `INSERT INTO ambulances (
         driver_id, plate_number, ambulance_type, license_number, hospital_id, status, is_verified, current_location
       )
       VALUES (
         $1, $2, $3, $4, $5, 'AVAILABLE', TRUE,
         CASE WHEN $6::double precision IS NOT NULL AND $7::double precision IS NOT NULL
           THEN ST_SetSRID(ST_MakePoint($7, $6), 4326)::geography
           ELSE NULL
         END
       )
       RETURNING id, driver_id, plate_number, ambulance_type, license_number, hospital_id, status, is_verified`,
      [
        userRow.id,
        plateNumber,
        ambulanceType,
        licenseNumber,
        hospitalId ?? null,
        lat ?? null,
        lng ?? null,
      ]
    );

    await client.query('COMMIT');

    const token = signAuthToken({
      userId: userRow.id,
      role: userRow.role,
      phone: userRow.phone,
    });

    res.status(201).json({
      token,
      user: formatUser(userRow),
      ambulance: ambulanceResult.rows[0],
    });
  } catch (err) {
    await client.query('ROLLBACK');
    if (isPgUniqueError(err)) {
      res.status(409).json({ error: 'Phone number or ambulance plate number already exists' });
      return;
    }
    console.error('[registerDriver] Transaction error:', err);
    res.status(500).json({ error: 'Failed to register ambulance driver' });
  } finally {
    client.release();
  }
}

export async function registerAuthority(req: Request, res: Response): Promise<void> {
  const { name, phone, password, role, hospitalName, availableBeds, specialties, lat, lng } =
    req.body as RegisterAuthorityInput;

  const passwordHash = hashPassword(password);
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const userResult = await client.query<DbUserRow>(
      `INSERT INTO users (name, phone, password_hash, role, is_online, commuter_mode, current_location)
       VALUES (
         $1, $2, $3, $4, TRUE, FALSE,
         CASE WHEN $5::double precision IS NOT NULL AND $6::double precision IS NOT NULL
           THEN ST_SetSRID(ST_MakePoint($6, $5), 4326)::geography
           ELSE NULL
         END
       )
       RETURNING id, name, phone, role, is_online, commuter_mode, updated_at`,
      [name, phone, passwordHash, role, lat ?? null, lng ?? null]
    );

    const userRow = userResult.rows[0];
    let hospitalRow = null;

    if (role === 'HOSPITAL' && hospitalName && lat !== undefined && lng !== undefined) {
      const hospResult = await client.query(
        `INSERT INTO hospitals (admin_id, name, location, specialties, available_beds, is_open)
         VALUES ($1, $2, ST_SetSRID(ST_MakePoint($4, $3), 4326)::geography, $5, $6, TRUE)
         RETURNING id, admin_id, name, specialties, available_beds, is_open`,
        [userRow.id, hospitalName, lat, lng, specialties ?? ['Trauma', 'Emergency'], availableBeds ?? 10]
      );
      hospitalRow = hospResult.rows[0];
    }

    await client.query('COMMIT');

    const token = signAuthToken({
      userId: userRow.id,
      role: userRow.role,
      phone: userRow.phone,
    });

    res.status(201).json({
      token,
      user: formatUser(userRow),
      ...(hospitalRow ? { hospital: hospitalRow } : {}),
    });
  } catch (err) {
    await client.query('ROLLBACK');
    if (isPgUniqueError(err)) {
      res.status(409).json({ error: 'Phone number is already registered' });
      return;
    }
    console.error('[registerAuthority] Transaction error:', err);
    res.status(500).json({ error: 'Failed to register authority account' });
  } finally {
    client.release();
  }
}

export async function login(req: Request, res: Response): Promise<void> {
  const { phone, password } = req.body as LoginInput;

  try {
    const userResult = await pool.query<DbUserRow>(
      `SELECT id, name, phone, password_hash, role, is_online, commuter_mode, updated_at
       FROM users
       WHERE phone = $1`,
      [phone]
    );

    const userRow = userResult.rows[0];
    if (!userRow || !userRow.password_hash || !verifyPassword(password, userRow.password_hash)) {
      res.status(401).json({ error: 'Invalid phone number or password' });
      return;
    }

    let ambulance = null;
    let hospital = null;

    if (userRow.role === 'DRIVER') {
      const ambRes = await pool.query(
        `SELECT id, driver_id, plate_number, ambulance_type, license_number, hospital_id, status, is_verified
         FROM ambulances WHERE driver_id = $1 LIMIT 1`,
        [userRow.id]
      );
      ambulance = ambRes.rows[0] ?? null;
    } else if (userRow.role === 'HOSPITAL') {
      const hospRes = await pool.query(
        `SELECT id, admin_id, name, specialties, available_beds, is_open
         FROM hospitals WHERE admin_id = $1 LIMIT 1`,
        [userRow.id]
      );
      hospital = hospRes.rows[0] ?? null;
    }

    const token = signAuthToken({
      userId: userRow.id,
      role: userRow.role,
      phone: userRow.phone,
    });

    res.status(200).json({
      token,
      user: formatUser(userRow),
      ...(ambulance ? { ambulance } : {}),
      ...(hospital ? { hospital } : {}),
    });
  } catch (err) {
    console.error('[login] Error:', err);
    res.status(500).json({ error: 'Failed to authenticate user' });
  }
}
