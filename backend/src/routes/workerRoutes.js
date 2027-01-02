import { Router } from 'express';
import * as ctrl from '../controllers/workerController.js';
import { getPublicWorkerProfile } from '../controllers/workerPublicProfileController.js';
import * as payout from '../controllers/workerPayoutController.js';
import * as hire from '../controllers/workerHireRequestController.js';
import { protect, restrictTo } from '../middleware/auth.js';
import multer from 'multer';

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });
const router = Router();

router.get('/nearby', ctrl.getNearbyWorkers);
router.get('/:id/public', getPublicWorkerProfile);
router.post('/hire-requests', protect, restrictTo('customer'), hire.createWorkerHireRequest);
router.get('/hire-requests/mine', protect, restrictTo('customer'), hire.getCustomerWorkerHireRequests);
router.patch('/hire-requests/:id/cancel', protect, restrictTo('customer'), hire.cancelWorkerHireRequest);
router.get('/hire-requests/inbox', protect, restrictTo('worker'), hire.getWorkerHireInbox);
router.patch('/hire-requests/:id/respond', protect, restrictTo('worker'), hire.respondToWorkerHireRequest);
router.post('/register', protect, restrictTo('worker'), ctrl.registerWorker);
router.get('/me', protect, restrictTo('worker'), ctrl.getMyWorkerProfile);
router.get('/certificates/:period', protect, restrictTo('worker'), ctrl.downloadExperienceCertificate);
router.get('/applications', protect, restrictTo('worker'), ctrl.getMyApplications);
router.get('/earnings', protect, restrictTo('worker'), ctrl.getWorkerEarnings);
router.get('/me/payouts', protect, restrictTo('worker'), payout.getMyWorkerPayouts);
router.post('/me/payouts', protect, restrictTo('worker'), payout.requestWorkerPayout);
router.patch('/me', protect, restrictTo('worker'), ctrl.updateMyWorkerProfile);
router.post('/documents', protect, restrictTo('worker'), upload.single('document'), ctrl.uploadWorkerDocument);
router.patch('/availability', protect, restrictTo('worker'), ctrl.toggleAvailability);
router.post('/location/heartbeat', protect, restrictTo('worker'), ctrl.heartbeatWorkerLocation);

export default router;
