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
// PayU posts the signed gateway response without the customer's bearer token.
// The controller validates the PayU response hash before updating payment state.
router.get('/payu/callback', ctrl.payuCallback);
router.post('/payu/callback', ctrl.payuCallback);

router.use(protect);
router.get('/wallet', wallet.getWallet);
router.get('/wallet/transactions', wallet.getWalletTransactions);
router.post('/wallet/redeem-promo', paymentLimiter, wallet.redeemWalletPromo);
router.post('/order', paymentLimiter, ctrl.createOrder);
router.post('/payu/checkout-pro/hash', paymentLimiter, ctrl.generateCheckoutProHash);
router.post('/verify', paymentLimiter, ctrl.verifyPayment);
router.get('/:paymentId/status', paymentLimiter, ctrl.getPaymentStatus);
router.post('/:paymentId/reconcile', paymentLimiter, ctrl.reconcilePayuPayment);

export default router;
