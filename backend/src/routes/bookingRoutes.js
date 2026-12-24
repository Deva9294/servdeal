import { Router } from 'express';
import * as ctrl from '../controllers/bookingController.js';
import { protect, restrictTo } from '../middleware/auth.js';
import { workPhotoUpload } from '../middleware/workPhotoUpload.js';
import { otpSendLimiter, otpVerifyLimiter } from '../middleware/otpLimiter.js';

const router = Router();

router.use(protect);

router.post('/', restrictTo('customer'), ctrl.createBooking);
router.get('/my', restrictTo('customer'), ctrl.getMyBookings);
router.post('/:id/cancel', restrictTo('customer'), ctrl.cancelMyBooking);
router.delete('/:id/my-history', restrictTo('customer'), ctrl.deleteMyFailedBooking);
router.get('/provider', restrictTo('provider'), ctrl.getProviderBookings);
router.get('/:id/tracking', ctrl.getBookingTracking);
router.get('/:id', ctrl.getBooking);
router.post('/:id/start-otp', restrictTo('customer'), otpSendLimiter, ctrl.sendBookingStartOTP);
router.post('/:id/completion-otp', restrictTo('customer'), otpSendLimiter, ctrl.sendBookingCompletionOTP);

// Provider actions
router.post('/:id/accept', restrictTo('provider'), ctrl.acceptBooking);
router.post('/:id/reject', restrictTo('provider'), ctrl.rejectBooking);
router.post('/:id/start', restrictTo('provider'), ctrl.startJob);
router.post('/:id/arrived', restrictTo('provider'), ctrl.markArrived);
router.post('/:id/work/start', restrictTo('provider'), otpVerifyLimiter, ctrl.startWork);
router.patch('/:id/location', restrictTo('provider'), ctrl.updateJobLocation);
router.post('/:id/work-photos', restrictTo('provider'), workPhotoUpload.single('photo'), ctrl.uploadWorkPhoto);
router.post('/:id/complete', restrictTo('provider'), otpVerifyLimiter, ctrl.completeJob);
router.post('/:id/cash-payment/received', restrictTo('provider'), ctrl.confirmCashPayment);

export default router;
