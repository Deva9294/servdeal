import { Router } from 'express';
import multer from 'multer';
import * as controller from '../controllers/providerProfileController.js';
import { protect, restrictTo } from '../middleware/auth.js';

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });

// Provider endpoints are restricted by role as well as authentication.
router.post('/profile', protect, restrictTo('provider'), controller.upsertProfile);
router.get('/profile/me', protect, restrictTo('provider'), controller.getMyProfile);
router.patch('/availability', protect, restrictTo('provider'), controller.toggleAvailability);
router.patch('/schedule', protect, restrictTo('provider'), controller.updateSchedule);
router.post('/document', protect, restrictTo('provider'), upload.single('document'), controller.uploadDocument);
router.post('/image', protect, restrictTo('provider'), upload.single('image'), controller.uploadImage);
router.patch('/bank', protect, restrictTo('provider'), controller.updateBankDetails);

// Admin endpoints
router.get('/admin/all', protect, restrictTo('admin', 'superadmin'), controller.listProviders);
router.get('/admin/:id', protect, restrictTo('admin', 'superadmin'), controller.getProviderById);
router.patch('/admin/:id/verify', protect, restrictTo('admin', 'superadmin'), controller.verifyProvider);
router.patch('/admin/:id/toggle', protect, restrictTo('admin', 'superadmin'), controller.adminToggleProvider);

export default router;
