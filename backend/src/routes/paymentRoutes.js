import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import * as ctrl from '../controllers/paymentController.js';
import * as wallet from '../controllers/walletController.js';
import { protect } from '../middleware/auth.js';

const router = Router();

const paymentLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 20,
  message: { success: false, message: 'Too many payment requests. Please try again later.' },
  standardHeaders: true,
  legacyHeaders: false,
});

router.get('/config', ctrl.getConfig);
router.get('/payu/mobile-checkout', ctrl.mobilePayuCheckoutPage);
// PayU posts the signed gateway response without the customer's bearer token.
// The controller validates the PayU response hash before updating payment state.
router.get('/payu/callback', ctrl.payuCallback);
router.post('/payu/callback', ctrl.payuCallback);

const paymentStatusLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 60,
  message: { success: false, message: 'Payment status checks are temporarily limited. Please wait and retry.' },
  standardHeaders: true,
  legacyHeaders: false,
});

router.use(protect);
router.get('/wallet', wallet.getWallet);
router.get('/wallet/transactions', wallet.getWalletTransactions);
router.post('/wallet/redeem-promo', paymentLimiter, wallet.redeemWalletPromo);
router.post('/order', paymentLimiter, ctrl.createOrder);
router.post('/payu/intent', paymentLimiter, ctrl.initiatePayuIntent);
router.post('/payu/mobile-checkout-ticket', paymentLimiter, ctrl.createMobilePayuCheckoutTicket);
router.post('/verify', paymentLimiter, ctrl.verifyPayment);
router.get('/booking/:bookingId/status', paymentStatusLimiter, ctrl.verifyBookingPaymentStatus);

export default router;
