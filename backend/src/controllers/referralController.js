import ReferralReward from '../models/ReferralReward.js';
import User from '../models/User.js';
import Wallet from '../models/Wallet.js';
import WalletTransaction from '../models/WalletTransaction.js';
import Booking from '../models/Booking.js';
import Notification from '../models/Notification.js';
import { AppError } from '../utils/AppError.js';
import { catchAsync } from '../utils/catchAsync.js';
import { countUniqueReferees } from '../utils/referralMetrics.js';
import { isBookingFullyPaidForReferral } from '../utils/referralEligibility.js';

const commitReferralCredit = async ({ referrerId, refereeId, code, amount, trigger, bookingId = null }) => {
  const session = await Wallet.startSession();
  let reward;
  try {
    await session.withTransaction(async () => {
      const existing = await ReferralReward.findOne({ referee: refereeId, trigger }).session(session);
      if (existing) {
        reward = existing;
        return;
      }

      const transactionId = trigger === 'signup'
        ? `REF-SIGNUP-${refereeId}`
        : `REF-FIRSTBOOKING-${refereeId}`;
      const wallet = await Wallet.findOneAndUpdate(
        { user: referrerId },
        { $inc: { balance: amount } },
        { new: true, upsert: true, setDefaultsOnInsert: true, session }
      );
      const created = await ReferralReward.create([{
        referrer: referrerId,
        referee: refereeId,
        referrerCode: code,
        amount,
        trigger,
        booking: bookingId,
        status: 'credited',
        creditedAt: new Date(),
      }], { session });
      await WalletTransaction.create([{
        user: referrerId,
        wallet: wallet._id,
        transactionId,
        amount,
        type: 'credit',
        status: 'success',
        description: trigger === 'signup' ? 'Referral signup reward' : 'Referral first paid booking reward',
        metadata: { source: 'referral', trigger, refereeId: String(refereeId), bookingId: bookingId ? String(bookingId) : undefined },
        processedAt: new Date(),
      }], { session });
      await User.findByIdAndUpdate(referrerId, { $inc: { walletBalance: amount } }, { session });
      await Notification.create([{
        user: referrerId,
        title: trigger === 'signup' ? 'Referral Reward' : 'Referral Booking Reward',
        message: trigger === 'signup'
          ? 'You earned ₹50 for a new signup!'
          : 'You earned ₹100 for your referral’s first paid booking!',
        type: 'referral',
        link: '/dashboard/refer',
        metadata: { refereeId: String(refereeId), bookingId: bookingId ? String(bookingId) : undefined },
      }], { session });
      reward = created[0];
    });
  } catch (error) {
    // A concurrent retry may win the unique (referee, trigger) index after
    // this transaction has already checked for an existing reward. The
    // losing request must resolve to that committed reward, not fail the
    // payment reconciliation that invoked it.
    if (error?.code !== 11000) throw error;
    reward = await ReferralReward.findOne({ referee: refereeId, trigger });
    if (!reward) throw error;
  } finally {
    await session.endSession();
  }
  return reward;
};

export const getMyReferrals = catchAsync(async (req, res) => {
  const rewards = await ReferralReward.find({ referrer: req.user._id })
    .populate('referee', 'name avatar createdAt')
    .sort({ createdAt: -1 });

  const totalEarned = rewards
    .filter((r) => r.status === 'credited')
    .reduce((sum, r) => sum + r.amount, 0);

  const pendingCount = rewards.filter((r) => r.status === 'pending').length;
  // A referred customer can earn both signup and first-booking milestones.
  // Count distinct customers, not reward ledger rows, in the "Friends joined" metric.
  const totalCount = countUniqueReferees(rewards);

  res.json({ success: true, rewards, totalEarned, pendingCount, totalCount, rewardCount: rewards.length });
});

export const claimReferral = catchAsync(async (req, res) => {
  const code = String(req.body.code || '').trim().toUpperCase();
  if (!code) throw new AppError('Enter a referral code', 400);
  const referrer = await User.findOne({ referralCode: code }).select('_id referralCode');
  if (!referrer) throw new AppError('Invalid referral code', 400);
  if (String(referrer._id) === String(req.user._id)) throw new AppError('Cannot use your own code', 400);

  const existing = await ReferralReward.findOne({ referee: req.user._id });
  if (existing) throw new AppError('You have already used a referral code', 400);

  const linked = await User.updateOne(
    { _id: req.user._id, referredBy: { $exists: false } },
    { $set: { referredBy: referrer._id } }
  );
  if (!linked.modifiedCount) throw new AppError('A referral code has already been applied to this account', 409);

  let reward;
  try {
    reward = await commitReferralCredit({
      referrerId: referrer._id,
      refereeId: req.user._id,
      code,
      amount: 50,
      trigger: 'signup',
    });
  } catch (error) {
    await User.updateOne(
      { _id: req.user._id, referredBy: referrer._id },
      { $unset: { referredBy: 1 } }
    );
    throw error;
  }

  const io = req.app.get('io');
  io?.to(`user:${referrer._id}`).emit('notification', {
    title: 'Referral Reward',
    message: 'You earned ₹50 for a new signup!',
  });

  res.json({ success: true, reward });
});

export const awardFirstPaidBookingReferral = async ({ customerId, bookingId, io }) => {
  const booking = await Booking.findOne({
    _id: bookingId,
    customer: customerId,
    status: 'completed',
  }).select('_id customer createdAt status paymentStatus advancePaymentStatus finalAmount estimatedAmount advanceAmount finalPaymentStatus');
  if (!booking || !isBookingFullyPaidForReferral(booking)) {
    throw new AppError('Only a completed and fully paid booking can qualify for a referral reward.', 403);
  }

  const user = await User.findById(customerId).select('referredBy');
  if (!user?.referredBy) return null;

  const earlierBookings = await Booking.find({
    customer: customerId,
    _id: { $ne: booking._id },
    createdAt: { $lt: booking.createdAt },
    status: 'completed',
  }).select('status paymentStatus advancePaymentStatus finalAmount estimatedAmount advanceAmount finalPaymentStatus').lean();
  if (earlierBookings.some(isBookingFullyPaidForReferral)) return null;

  const referrer = await User.findById(user.referredBy).select('referralCode');
  if (!referrer) throw new AppError('Referral owner account was not found.', 404);

  const reward = await commitReferralCredit({
    referrerId: user.referredBy,
    refereeId: customerId,
    code: referrer.referralCode || '',
    amount: 100,
    trigger: 'first_booking',
    bookingId: booking._id,
  });

  io?.to(`user:${user.referredBy}`).emit('notification', {
    title: 'Referral Booking Reward',
    message: 'You earned ₹100 for a referral’s first paid booking!',
  });
  return reward;
};

export const processBookingReferral = catchAsync(async (req, res) => {
  const bookingId = String(req.body.bookingId || '').trim();
  if (!bookingId) throw new AppError('Booking reference is required.', 400);
  const reward = await awardFirstPaidBookingReferral({
    customerId: req.user._id,
    bookingId,
    io: req.app.get('io'),
  });
  res.json({ success: true, reward, message: reward ? undefined : 'No referrer' });
});
