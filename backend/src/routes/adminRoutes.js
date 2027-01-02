import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import * as ctrl from '../controllers/adminController.js';
import * as booking from '../controllers/bookingController.js';
import * as wallet from '../controllers/walletController.js';
import * as payout from '../controllers/providerPayoutController.js';
import * as workerPayout from '../controllers/workerPayoutController.js';
import * as adminWorker from '../controllers/adminWorkerController.js';
import * as payments from '../controllers/paymentController.js';
import { protect, restrictTo } from '../middleware/auth.js';

const router = Router();

const adminLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  message: { success: false, message: 'Too many requests from this admin' },
  standardHeaders: true,
  legacyHeaders: false,
});

router.use(protect, restrictTo('admin', 'superadmin'), adminLimiter);
router.get('/dashboard', ctrl.getDashboardStats);
router.get('/users', ctrl.getUsers);
router.get('/users/:id/profile', ctrl.getUserProfile);
router.patch('/users/:id', ctrl.updateUser);
router.delete('/users/:id', ctrl.deleteUser);
router.get('/providers', ctrl.getProviders);
router.get('/providers/pending', ctrl.getPendingVerifications);
router.get('/shop-locations/pending', ctrl.getPendingShopLocationReviews);
router.patch('/providers/:id/shop-location/review', ctrl.reviewShopLocation);
router.patch('/providers/:id/verify', ctrl.verifyProvider);
router.get('/bookings', booking.getAllBookings);
router.get('/provider-payouts', payout.getAdminPayouts);
router.patch('/provider-payouts/:id/release', payout.releaseProviderPayout);
router.patch('/provider-payouts/:id/reject', payout.rejectProviderPayout);
router.get('/workers', adminWorker.getPendingWorkers);
router.patch('/workers/:id/verify', adminWorker.reviewWorker);
router.patch('/workers/:id/location/review', adminWorker.reviewWorkerLocation);
router.get('/worker-payouts', workerPayout.getAdminWorkerPayouts);
router.patch('/worker-payouts/:id/release', workerPayout.releaseWorkerPayout);
router.patch('/worker-payouts/:id/reject', workerPayout.rejectWorkerPayout);
router.get('/analytics/retention', ctrl.getCustomerRetentionAnalytics);
router.get('/wallet/stats', wallet.getWalletStats);
router.get('/wallet/transactions', wallet.getAllWalletTransactions);
router.get('/wallet/payment-logs', wallet.getPaymentLogs);
router.get('/wallet/failed-payments', wallet.getFailedPayments);
router.post('/payments/reconcile-booking/:bookingId', payments.reconcileBookingPayment);

export default router;
