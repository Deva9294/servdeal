import { Router } from 'express';
import { protect, restrictTo } from '../middleware/auth.js';
import {
  getMyCashback,
  getCashbackStats,
  getAdminCashbackAnalytics,
} from '../controllers/cashbackController.js';

const router = Router();

router.get('/my', protect, getMyCashback);
router.get('/stats', protect, getCashbackStats);
router.get('/admin/analytics', protect, restrictTo('admin', 'superadmin'), getAdminCashbackAnalytics);

export default router;
