import { Router } from 'express';
import { protect, restrictTo } from '../middleware/auth.js';
import { getMyIdentityCard, updateMyIdentityCard } from '../controllers/identityCardController.js';

const router = Router();
router.use(protect, restrictTo('provider', 'worker', 'employee'));
router.get('/me', getMyIdentityCard);
router.patch('/me', updateMyIdentityCard);
export default router;
