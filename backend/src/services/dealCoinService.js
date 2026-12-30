import mongoose from 'mongoose';
import Booking from '../models/Booking.js';
import DealCoinTransaction from '../models/DealCoinTransaction.js';
import Notification from '../models/Notification.js';
import { isBookingFullyPaidForReferral } from '../utils/referralEligibility.js';
import { calculateDealCoins, dealCoinWalletValue } from '../utils/dealCoinRules.js';

const transactionIdFor = (bookingId) => `DEALCOIN-BOOKING-${String(bookingId)}`;

export const awardDealCoinsForBooking = async ({ bookingId, io } = {}) => {
  if (!mongoose.isValidObjectId(bookingId)) return { credited: false, reason: 'invalid_booking' };
  const booking = await Booking.findById(bookingId)
    .select('_id customer status paymentStatus advancePaymentStatus finalAmount estimatedAmount advanceAmount finalPaymentStatus refundedAmount refundReservedAmount bookingId')
    .lean();
  if (!booking || !isBookingFullyPaidForReferral(booking) || Number(booking.refundReservedAmount || 0) > 0) {
    return { credited: false, reason: 'not_eligible' };
  }
  const netPaid = Math.max(0, Number(booking.finalAmount ?? booking.estimatedAmount ?? 0) - Number(booking.refundedAmount || 0));
  const coins = calculateDealCoins(netPaid);
  if (!coins) return { credited: false, reason: 'below_earning_threshold' };

  const session = await mongoose.startSession();
  let outcome = { credited: false, reason: 'duplicate_or_not_eligible' };
  try {
    await session.withTransaction(async () => {
      const existing = await DealCoinTransaction.findOne({ booking: booking._id, type: 'credit' }).session(session);
      if (existing) {
        outcome = { credited: false, duplicate: true, coins: existing.coins, transactionId: existing.transactionId };
        return;
      }
      const created = await DealCoinTransaction.create([{
        user: booking.customer,
        booking: booking._id,
        transactionId: transactionIdFor(booking._id),
        coins,
        type: 'credit',
        status: 'success',
        description: `Deal Coins earned for booking ${booking.bookingId || booking._id}`,
        metadata: { source: 'completed_fully_paid_booking', paidAmount: netPaid, earningRate: '10 coins per ₹100' },
      }], { session });
      await Notification.create([{
        user: booking.customer,
        title: 'Deal Coins earned!',
        message: `You earned ${coins} Deal Coins for your completed ServDeal booking.`,
        type: 'reward',
        link: '/dashboard/deal-coins',
        metadata: { bookingId: String(booking._id), coins, transactionId: created[0].transactionId },
      }], { session });
      outcome = { credited: true, coins, walletValue: dealCoinWalletValue(coins), transactionId: created[0].transactionId };
    });
  } finally {
    await session.endSession();
  }
  if (outcome.credited) io?.to(`user:${booking.customer}`).emit('notification', {
    title: 'Deal Coins earned!',
    message: `You earned ${coins} Deal Coins for your completed booking.`,
    type: 'reward',
  });
  return outcome;
};
