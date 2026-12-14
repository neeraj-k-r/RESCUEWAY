import { Response } from 'express';
import { z } from 'zod';
import { pool } from '../config/db';
import type { AuthenticatedRequest } from '../middleware/auth';

const hospitalIdParamSchema = z.string().uuid('Invalid hospital ID');

export const updateHospitalAvailabilitySchema = z
  .object({
    isOpen: z.boolean().optional(),
    availableBeds: z.number().int().min(0).optional(),
  })
  .refine((data) => data.isOpen !== undefined || data.availableBeds !== undefined, {
    message: 'Provide isOpen or availableBeds to update',
  });

export async function updateHospitalAvailability(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  if (!req.user) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  const parsedId = hospitalIdParamSchema.safeParse(req.params.id);
  if (!parsedId.success) {
    res.status(400).json({ error: 'Invalid hospital ID format' });
    return;
  }

  const hospitalId = parsedId.data;
  const { isOpen, availableBeds } = req.body as z.infer<
    typeof updateHospitalAvailabilitySchema
  >;

  try {
    const result = await pool.query(
      `UPDATE hospitals
       SET
         is_open = COALESCE($1, is_open),
         available_beds = COALESCE($2, available_beds)
       WHERE id = $3 AND admin_id = $4
       RETURNING id, admin_id, name, specialties, available_beds, is_open`,
      [isOpen ?? null, availableBeds ?? null, hospitalId, req.user.userId]
    );

    if (result.rowCount === 0) {
      res.status(404).json({
        error: 'Hospital not found or you are not the assigned hospital admin',
      });
      return;
    }

    res.status(200).json({ hospital: result.rows[0] });
  } catch (err) {
    console.error('[updateHospitalAvailability] Error:', err);
    res.status(500).json({ error: 'Failed to update hospital availability' });
  }
}
