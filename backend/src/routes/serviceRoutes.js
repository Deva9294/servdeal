import { Router } from 'express';
import * as ctrl from '../controllers/serviceController.js';
import { protect, restrictTo } from '../middleware/auth.js';
import { workPhotoUpload } from '../middleware/workPhotoUpload.js';

const router = Router();

router.get('/categories', ctrl.getCategories);
router.get('/admin/catalogue', protect, restrictTo('admin', 'superadmin'), ctrl.getAdminServices);
router.get('/by-category', ctrl.getServicesByCategory);
router.get('/', ctrl.getServices);
router.get('/:slug', ctrl.getServiceBySlug);
router.post('/', protect, restrictTo('admin', 'superadmin'), ctrl.createService);
router.patch('/:id', protect, restrictTo('admin', 'superadmin'), ctrl.updateService);
router.post('/:id/image', protect, restrictTo('admin', 'superadmin'), workPhotoUpload.single('image'), ctrl.uploadServiceImage);

export default router;
