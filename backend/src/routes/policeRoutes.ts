import { Router } from 'express';
import { clearJunction, clearJunctionSchema } from '../controllers/policeController';
import { authenticateJwt, requireRoles } from '../middleware/auth';
import { validateBody } from '../middleware/validate';

const router = Router();

router.post(
  '/clear-junction',
  authenticateJwt,
  requireRoles('POLICE'),
  validateBody(clearJunctionSchema),
  clearJunction
);

export default router;
