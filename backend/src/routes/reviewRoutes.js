import { Router } from 'express';
import * as ctrl from '../controllers/reviewController.js';
import { protect, restrictTo } from '../middleware/auth.js';

const router = Router();
router.get('/', ctrl.getReviews);
router.post('/', protect, ctrl.createReview);
router.post('/:id/report', protect, ctrl.reportReview);
router.patch('/:id/moderation', protect, restrictTo('admin', 'superadmin'), ctrl.moderateReview);

export default router;
