import { Pool } from 'pg';
import { env } from './env';

const isSupabaseDb =
  env.DATABASE_URL.includes('supabase.co') ||
  env.DATABASE_URL.includes('supabase.com');

export const pool = new Pool({
  connectionString: env.DATABASE_URL,
  max: 20,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
  ...(isSupabaseDb ? { ssl: { rejectUnauthorized: false } } : {}),
});

pool.on('error', (err) => {
  console.error('Unexpected PostgreSQL pool error:', err);
});

export async function verifyDatabaseConnection(): Promise<void> {
  const client = await pool.connect();
  try {
    const result = await client.query<{ postgis_version: string }>(
      'SELECT PostGIS_Version() AS postgis_version;'
    );
    console.log(
      `[DB] Connected to PostgreSQL with PostGIS (${result.rows[0]?.postgis_version ?? 'unknown'})`
    );
  } finally {
    client.release();
  }
}
