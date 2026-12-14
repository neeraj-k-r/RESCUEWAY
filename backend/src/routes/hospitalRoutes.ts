import { Router } from 'express';
import {
  updateHospitalAvailability,
  updateHospitalAvailabilitySchema,
} from '../controllers/hospitalController';
import { authenticateJwt, requireRoles } from '../middleware/auth';
import { validateBody } from '../middleware/validate';

const router = Router();

router.patch(
  '/:id/availability',
  authenticateJwt,
  requireRoles('HOSPITAL'),
  validateBody(updateHospitalAvailabilitySchema),
  updateHospitalAvailability
);

export default router;
