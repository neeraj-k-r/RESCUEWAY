import { Router } from 'express';
import {
  login,
  registerAuthority,
  registerCitizen,
  registerDriver,
} from '../controllers/authController';
import { validateBody } from '../middleware/validate';
import {
  loginSchema,
  registerAuthoritySchema,
  registerCitizenSchema,
  registerDriverSchema,
} from '../schemas/authSchemas';

const router = Router();

router.post('/register-citizen', validateBody(registerCitizenSchema), registerCitizen);
router.post('/register-driver', validateBody(registerDriverSchema), registerDriver);
router.post('/register-authority', validateBody(registerAuthoritySchema), registerAuthority);
router.post('/login', validateBody(loginSchema), login);

export default router;
