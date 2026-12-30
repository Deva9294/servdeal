import { Router } from 'express';
import { protect } from '../middleware/auth.js';
import { getMyDealCoins } from '../controllers/dealCoinController.js';

const router = Router();
router.get('/me', protect, getMyDealCoins);
export default router;
