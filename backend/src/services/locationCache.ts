import { pool } from '../config/db';
import type { UserRole } from '../types';

export interface LiveLocationEntry {
  userId: string;
  role: UserRole;
  lat: number;
  lng: number;
  heading: number;
  updatedAt: number;
}

const DB_FLUSH_INTERVAL_MS = 3000;

class LocationCacheService {
  private readonly store = new Map<string, LiveLocationEntry>();
  private readonly lastFlushedAt = new Map<string, number>();

  public get(userId: string): LiveLocationEntry | undefined {
    return this.store.get(userId);
  }

  public getAll(): LiveLocationEntry[] {
    return Array.from(this.store.values());
  }

  public remove(userId: string): void {
    this.store.delete(userId);
    this.lastFlushedAt.delete(userId);
  }

  /**
   * Updates in-memory live coordinates immediately and flushes to PostgreSQL/PostGIS
   * at most once every 3 seconds per user.
   */
  public async upsertLocation(
    userId: string,
    role: UserRole,
    lat: number,
    lng: number,
    heading = 0
  ): Promise<{ entry: LiveLocationEntry; flushedToDb: boolean }> {
    const now = Date.now();
    const entry: LiveLocationEntry = {
      userId,
      role,
      lat,
      lng,
      heading,
      updatedAt: now,
    };

    this.store.set(userId, entry);

    const lastFlush = this.lastFlushedAt.get(userId) ?? 0;
    if (now - lastFlush < DB_FLUSH_INTERVAL_MS) {
      return { entry, flushedToDb: false };
    }

    this.lastFlushedAt.set(userId, now);
    await this.flushToDatabase(entry);
    return { entry, flushedToDb: true };
  }

  private async flushToDatabase(entry: LiveLocationEntry): Promise<void> {
    const { userId, role, lat, lng } = entry;

    await pool.query(
      `UPDATE users
       SET current_location = ST_SetSRID(ST_MakePoint($2, $1), 4326)::geography,
           updated_at = NOW()
       WHERE id = $3`,
      [lat, lng, userId]
    );

    if (role === 'DRIVER') {
      await pool.query(
        `UPDATE ambulances
         SET current_location = ST_SetSRID(ST_MakePoint($2, $1), 4326)::geography
         WHERE driver_id = $3`,
        [lat, lng, userId]
      );
    }
  }
}

export const locationCache = new LocationCacheService();
