import { Router } from 'express';
import { updateOnlineStatus } from '../controllers/userController';
import { authenticateJwt } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { updateOnlineStatusSchema } from '../schemas/authSchemas';

const router = Router();

router.patch(
  '/online-status',
  authenticateJwt,
  validateBody(updateOnlineStatusSchema),
  updateOnlineStatus
);

export default router;
