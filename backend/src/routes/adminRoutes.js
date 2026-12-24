import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import * as ctrl from '../controllers/adminController.js';
import * as booking from '../controllers/bookingController.js';
import * as wallet from '../controllers/walletController.js';
import * as settlement from '../controllers/providerSettlementController.js';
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
router.get('/cities', ctrl.getAdminCities);
router.post('/cities', ctrl.createAdminCity);
router.patch('/cities/:id', ctrl.updateAdminCity);
router.get('/users', ctrl.getUsers);
router.patch('/users/:id', ctrl.updateUser);
router.get('/providers', ctrl.getProviders);
router.get('/providers/pending', ctrl.getPendingVerifications);
router.get('/shop-locations/pending', ctrl.getPendingShopLocationReviews);
router.patch('/providers/:id/shop-location/review', ctrl.reviewShopLocation);
router.patch('/providers/:id/verify', ctrl.verifyProvider);
router.get('/bookings', booking.getAllBookings);
router.get('/settlements', settlement.getAdminSettlements);
router.get('/settlements/summary', settlement.getAdminSettlementSummary);
router.post('/settlements/booking/:bookingId/generate', settlement.generateSettlement);
router.patch('/settlements/:id/approve', settlement.approveSettlement);
router.patch('/settlements/:id/reject', settlement.rejectSettlement);
router.patch('/settlements/:id/mark-paid', settlement.markSettlementPaid);
router.get('/analytics/retention', ctrl.getCustomerRetentionAnalytics);
router.get('/analytics/cities', ctrl.getCityAnalytics);
router.get('/wallet/stats', wallet.getWalletStats);
router.get('/wallet/transactions', wallet.getAllWalletTransactions);
router.get('/wallet/payment-logs', wallet.getPaymentLogs);
router.get('/wallet/failed-payments', wallet.getFailedPayments);

export default router;
