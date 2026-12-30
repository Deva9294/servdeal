import { Router } from 'express';
import authRoutes from './authRoutes.js';
import serviceRoutes from './serviceRoutes.js';
import bookingRoutes from './bookingRoutes.js';
import providerRoutes from './providerRoutes.js';
import providerProfileRoutes from './providerProfileRoutes.js';
import adminRoutes from './adminRoutes.js';
import paymentRoutes from './paymentRoutes.js';
import chatRoutes from './chatRoutes.js';
import notificationRoutes from './notificationRoutes.js';
import userRoutes from './userRoutes.js';
import supportRoutes from './supportRoutes.js';
import reviewRoutes from './reviewRoutes.js';
import workerRoutes from './workerRoutes.js';
import employerRoutes from './employerRoutes.js';
import jobPostRoutes from './jobPostRoutes.js';
import skillRoutes from './skillRoutes.js';
import jobAlertRoutes from './jobAlertRoutes.js';
import trainingRoutes from './trainingRoutes.js';
import toolRoutes from './toolRoutes.js';
import blogRoutes from './blogRoutes.js';
import couponRoutes from './couponRoutes.js';
import referralRoutes from './referralRoutes.js';
import dealCoinRoutes from './dealCoinRoutes.js';
import badgeRoutes from './badgeRoutes.js';
import aiRoutes from './aiRoutes.js';
import matchingRoutes from './matchingRoutes.js';
import teamRoutes from './teamRoutes.js';
import workerCardRoutes from './workerCardRoutes.js';
import refundRoutes from './refundRoutes.js';
import warrantyRoutes from './warrantyRoutes.js';
import cashbackRoutes from './cashbackRoutes.js';
import rebookRoutes from './rebookRoutes.js';
import leaderboardRoutes from './leaderboardRoutes.js';
import invoiceRoutes from './invoiceRoutes.js';
import enterpriseRoutes from './enterpriseRoutes.js';
import channelRoutes from './channelRoutes.js';
import identityCardRoutes from './identityCardRoutes.js';

const router = Router();

router.get('/', (req, res) => {
  res.json({ success: true, message: 'ServDeal API is running', timestamp: new Date().toISOString() });
});

router.use('/auth', authRoutes);
router.use('/services', serviceRoutes);
router.use('/bookings', bookingRoutes);
router.use('/providers', providerRoutes);
router.use('/providers', providerProfileRoutes);
router.use('/admin', adminRoutes);
router.use('/payments', paymentRoutes);
router.use('/chat', chatRoutes);
router.use('/notifications', notificationRoutes);
router.use('/users', userRoutes);
router.use('/support', supportRoutes);
router.use('/reviews', reviewRoutes);

router.use('/workers', workerRoutes);
router.use('/employers', employerRoutes);
router.use('/jobs', jobPostRoutes);
router.use('/skills', skillRoutes);
router.use('/job-alerts', jobAlertRoutes);
router.use('/training', trainingRoutes);
router.use('/tools', toolRoutes);
router.use('/blogs', blogRoutes);
router.use('/coupons', couponRoutes);
router.use('/referrals', referralRoutes);
router.use('/deal-coins', dealCoinRoutes);
router.use('/badges', badgeRoutes);
router.use('/ai', aiRoutes);
router.use('/matching', matchingRoutes);
router.use('/teams', teamRoutes);
router.use('/worker-cards', workerCardRoutes);

router.use('/refunds', refundRoutes);
router.use('/warranties', warrantyRoutes);
router.use('/cashback', cashbackRoutes);
router.use('/rebook', rebookRoutes);
router.use('/leaderboard', leaderboardRoutes);
router.use('/invoices', invoiceRoutes);
router.use('/enterprise', enterpriseRoutes);
router.use('/channels', channelRoutes);
router.use('/identity-cards', identityCardRoutes);

router.get('/health', (req, res) => {
  res.json({ success: true, message: 'ServDeal API is running' });
});

export default router;
