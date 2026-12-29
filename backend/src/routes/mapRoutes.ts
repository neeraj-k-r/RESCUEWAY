import { Router } from 'express';
import { getNearbyEntities, searchHospitals } from '../controllers/mapController';

const router = Router();

router.get('/nearby', getNearbyEntities);
router.get('/hospitals/search', searchHospitals);

export default router;
