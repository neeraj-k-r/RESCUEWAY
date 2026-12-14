import { Router } from 'express';
import { getNearbyEntities } from '../controllers/mapController';

const router = Router();

router.get('/nearby', getNearbyEntities);

export default router;
