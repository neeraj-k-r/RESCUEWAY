import { Response } from 'express';
import { z } from 'zod';
import { pool } from '../config/db';
import type { AuthenticatedRequest } from '../middleware/auth';
import { getIoInstance } from '../sockets/ioRegistry';

export const clearJunctionSchema = z.object({
  incidentId: z.string().uuid('Invalid incidentId'),
  junctionName: z.string().trim().min(2, 'junctionName is required').max(120),
});

export async function clearJunction(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  if (!req.user) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  const { incidentId, junctionName } = req.body as z.infer<typeof clearJunctionSchema>;

  try {
    const incidentRes = await pool.query<{
      id: string;
      incident_code: string;
      reporter_id: string;
      driver_id: string | null;
    }>(
      `SELECT
         i.id,
         i.incident_code,
         i.reporter_id,
         a.driver_id
       FROM incidents i
       LEFT JOIN ambulances a ON a.id = i.ambulance_id
       WHERE i.id = $1`,
      [incidentId]
    );

    const incident = incidentRes.rows[0];
    if (!incident) {
      res.status(404).json({ error: 'Incident not found' });
      return;
    }

    const payload = {
      incidentId: incident.id,
      incidentCode: incident.incident_code,
      junctionName,
      status: 'CLEARED',
      clearedByOfficerId: req.user.userId,
      clearedAt: new Date().toISOString(),
    };

    const io = getIoInstance();
    if (io) {
      io.to(`user:${incident.reporter_id}`).emit('junction:cleared', payload);
      if (incident.driver_id) {
        io.to(`user:${incident.driver_id}`).emit('junction:cleared', payload);
      }
      io.to('role:POLICE').emit('junction:cleared', payload);
    }

    res.status(200).json(payload);
  } catch (err) {
    console.error('[clearJunction] Error:', err);
    res.status(500).json({ error: 'Failed to broadcast junction clearance' });
  }
}
