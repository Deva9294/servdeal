import { Router } from 'express';
import * as ctrl from '../controllers/bookingController.js';
import { hideIncompleteBooking } from '../controllers/bookingHistoryController.js';
import { protect, restrictTo } from '../middleware/auth.js';
import { workPhotoUpload } from '../middleware/workPhotoUpload.js';

const router = Router();

router.use(protect);

router.post('/', ctrl.createBooking);
router.get('/my', ctrl.getMyBookings);
router.delete('/:id/customer-history', hideIncompleteBooking);
router.get('/provider', restrictTo('provider'), ctrl.getProviderBookings);
router.get('/:id/tracking', ctrl.getBookingTracking);
router.get('/:id', ctrl.getBooking);

// Provider actions
router.post('/:id/accept', restrictTo('provider'), ctrl.acceptBooking);
router.post('/:id/reject', restrictTo('provider'), ctrl.rejectBooking);
router.post('/:id/start', restrictTo('provider'), ctrl.startJob);
router.post('/:id/arrived', restrictTo('provider'), ctrl.markArrived);
router.post('/:id/work/start', restrictTo('provider'), ctrl.startWork);
router.patch('/:id/location', restrictTo('provider'), ctrl.updateJobLocation);
router.post('/:id/work-photos', restrictTo('provider'), workPhotoUpload.single('photo'), ctrl.uploadWorkPhoto);
router.post('/:id/complete', restrictTo('provider'), ctrl.completeJob);
router.post('/:id/cash-payment/received', restrictTo('provider'), ctrl.confirmCashPayment);

export default router;
