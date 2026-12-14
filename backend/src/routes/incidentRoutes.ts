import { Router } from 'express';
import {
  acceptIncident,
  completeIncident,
  getActiveIncidents,
  pickupPatient,
  reportIncident,
} from '../controllers/incidentController';
import { authenticateJwt, requireRoles } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { reportIncidentSchema } from '../schemas/incidentSchemas';

const router = Router();

router.get('/active', authenticateJwt, getActiveIncidents);

router.post(
  '/report',
  authenticateJwt,
  requireRoles('CITIZEN'),
  validateBody(reportIncidentSchema),
  reportIncident
);

router.post(
  '/:id/accept',
  authenticateJwt,
  requireRoles('DRIVER'),
  acceptIncident
);

router.post(
  '/:id/pickup',
  authenticateJwt,
  requireRoles('DRIVER'),
  pickupPatient
);

router.post(
  '/:id/complete',
  authenticateJwt,
  requireRoles('DRIVER'),
  completeIncident
);

export default router;
