import { Router } from 'express';
import { protect, restrictTo } from '../middleware/auth.js';
import {
  requestRefund,
  getMyRefunds,
  approveRefund,
  rejectRefund,
  processRefund,
  getAdminRefunds,
} from '../controllers/refundController.js';

const router = Router();

router.post('/request', protect, requestRefund);
router.get('/my', protect, getMyRefunds);
router.get('/admin/all', protect, restrictTo('admin', 'superadmin'), getAdminRefunds);
router.patch('/admin/:id/approve', protect, restrictTo('admin', 'superadmin'), approveRefund);
router.patch('/admin/:id/reject', protect, restrictTo('admin', 'superadmin'), rejectRefund);
router.patch('/admin/:id/process', protect, restrictTo('admin', 'superadmin'), processRefund);

export default router;
