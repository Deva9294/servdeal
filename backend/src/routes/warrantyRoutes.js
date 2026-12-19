import { Router } from 'express';
import { protect, restrictTo } from '../middleware/auth.js';
import {
  createWarranty,
  getMyWarranties,
  getWarranty,
  submitClaim,
  updateClaimStatus,
  getAdminWarranties,
} from '../controllers/warrantyController.js';

const router = Router();

router.post('/', protect, createWarranty);
router.get('/my', protect, getMyWarranties);
router.get('/:id', protect, getWarranty);
router.post('/:id/claim', protect, submitClaim);
router.get('/admin/all', protect, restrictTo('admin', 'superadmin'), getAdminWarranties);
router.patch('/admin/:id/claim', protect, restrictTo('admin', 'superadmin'), updateClaimStatus);

export default router;
