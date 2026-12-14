import { Response } from 'express';
import { pool } from '../config/db';
import type { AuthenticatedRequest } from '../middleware/auth';
import type { UpdateOnlineStatusInput } from '../schemas/authSchemas';

export async function updateOnlineStatus(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  if (!req.user) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  const { isOnline, commuterMode, lat, lng } = req.body as UpdateOnlineStatusInput;

  try {
    const result = await pool.query(
      `UPDATE users
       SET
         is_online = COALESCE($1, is_online),
         commuter_mode = COALESCE($2, commuter_mode),
         current_location = CASE
           WHEN $3::double precision IS NOT NULL AND $4::double precision IS NOT NULL
             THEN ST_SetSRID(ST_MakePoint($4, $3), 4326)::geography
           ELSE current_location
         END,
         updated_at = NOW()
       WHERE id = $5
       RETURNING id, name, phone, role, is_online, commuter_mode, updated_at`,
      [isOnline ?? null, commuterMode ?? null, lat ?? null, lng ?? null, req.user.userId]
    );

    if (result.rowCount === 0) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    const row = result.rows[0];
    res.status(200).json({
      user: {
        id: row.id,
        name: row.name,
        phone: row.phone,
        role: row.role,
        isOnline: row.is_online,
        commuterMode: row.commuter_mode,
        updatedAt: row.updated_at,
      },
    });
  } catch (err) {
    console.error('[updateOnlineStatus] Error:', err);
    res.status(500).json({ error: 'Failed to update online status' });
  }
}
