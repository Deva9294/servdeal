import mongoose from 'mongoose';
import Booking from '../models/Booking.js';
import User from '../models/User.js';
import DealCoinTransaction from '../models/DealCoinTransaction.js';
import { dealCoinWalletValue } from '../utils/dealCoinRules.js';

export const MIN_DEAL_COIN_REDEMPTION = 1000;
export const MAX_DEAL_COIN_BOOKING_PERCENT = 20;

const transactionId = (bookingId, type) => `DEALCOIN-${type.toUpperCase()}-${String(bookingId)}`;

const getAvailableCoins = async (userId, session) => {
  const rows = await DealCoinTransaction.aggregate([
    { $match: { user: new mongoose.Types.ObjectId(String(userId)), status: 'success' } },
    { $group: { _id: null, balance: { $sum: { $cond: [{ $eq: ['$type', 'debit'] }, { $multiply: ['$coins', -1] }, '$coins'] } } } },
  ]).session(session);
  return Math.max(0, Number(rows[0]?.balance || 0));
};

/**
 * Debits an immutable Deal Coins ledger entry for a booking.
 * Caller must pass the server-calculated payable amount, never a client price.
 */
export const redeemDealCoinsForBooking = async ({ userId, bookingId, payableAmount, requestedCoins } = {}) => {
  if (!mongoose.isValidObjectId(userId) || !mongoose.isValidObjectId(bookingId)) {
    return { redeemed: false, reason: 'invalid_reference' };
  }
  const payable = Number(payableAmount);
  const requested = Math.floor(Number(requestedCoins));
  if (!Number.isFinite(payable) || payable <= 0 || !Number.isFinite(requested) || requested < MIN_DEAL_COIN_REDEMPTION) {
    return { redeemed: false, reason: 'minimum_redemption_1000_coins_required' };
  }

  const session = await mongoose.startSession();
  let outcome = { redeemed: false, reason: 'not_processed' };
  try {
    await session.withTransaction(async () => {
      const booking = await Booking.findOne({ _id: bookingId, customer: userId }).session(session);
      if (!booking) {
        outcome = { redeemed: false, reason: 'booking_not_found' };
        return;
      }
      const existing = await DealCoinTransaction.findOne({ booking: bookingId, type: 'debit' }).session(session);
      if (existing) {
        outcome = {
          redeemed: true, duplicate: true, coins: existing.coins,
          discountAmount: dealCoinWalletValue(existing.coins), transactionId: existing.transactionId,
        };
        return;
      }

      const maxDiscount = Math.round(payable * MAX_DEAL_COIN_BOOKING_PERCENT) / 100;
      const maxCoins = Math.floor(maxDiscount * 100);
      const coins = Math.min(requested, maxCoins);
      if (coins < MIN_DEAL_COIN_REDEMPTION) {
        outcome = { redeemed: false, reason: 'booking_amount_below_minimum_or_20_percent_cap' };
        return;
      }

      // Force concurrent redemptions for one customer to contend on the same
      // document. MongoDB transaction retries then re-read the updated ledger.
      const lock = await User.updateOne(
        { _id: userId },
        { $inc: { dealCoinLedgerVersion: 1 } },
        { session }
      );
      if (!lock.matchedCount) {
        outcome = { redeemed: false, reason: 'customer_not_found' };
        return;
      }
      const available = await getAvailableCoins(userId, session);
      if (available < coins) {
        outcome = { redeemed: false, reason: 'insufficient_deal_coins', availableCoins: available };
        return;
      }

      const created = await DealCoinTransaction.create([{
        user: userId,
        booking: bookingId,
        transactionId: transactionId(bookingId, 'debit'),
        coins,
        type: 'debit',
        status: 'success',
        description: `Redeemed ${coins} Deal Coins on booking ${booking.bookingId || bookingId}`,
        metadata: { discountAmount: dealCoinWalletValue(coins), capPercent: MAX_DEAL_COIN_BOOKING_PERCENT },
      }], { session });
      outcome = {
        redeemed: true, coins, discountAmount: dealCoinWalletValue(coins),
        remainingCoins: available - coins, transactionId: created[0].transactionId,
      };
    });
  } catch (error) {
    if (error?.code !== 11000) throw error;
    const existing = await DealCoinTransaction.findOne({ booking: bookingId, type: 'debit' }).lean();
    if (!existing) throw error;
    outcome = {
      redeemed: true, duplicate: true, coins: existing.coins,
      discountAmount: dealCoinWalletValue(existing.coins), transactionId: existing.transactionId,
    };
  } finally {
    await session.endSession();
  }
  return outcome;
};

/** Restore the exact coin debit once when the associated booking is refunded. */
export const refundRedeemedDealCoins = async ({ userId, bookingId, reason = 'Booking refund' } = {}) => {
  if (!mongoose.isValidObjectId(userId) || !mongoose.isValidObjectId(bookingId)) {
    return { refunded: false, reason: 'invalid_reference' };
  }
  const session = await mongoose.startSession();
  let outcome = { refunded: false, reason: 'no_redemption' };
  try {
    await session.withTransaction(async () => {
      const debit = await DealCoinTransaction.findOne({
        user: userId, booking: bookingId, type: 'debit', status: 'success',
      }).session(session);
      if (!debit) return;
      const existing = await DealCoinTransaction.findOne({ booking: bookingId, type: 'refund' }).session(session);
      if (existing) {
        outcome = { refunded: true, duplicate: true, coins: existing.coins, transactionId: existing.transactionId };
        return;
      }
      const created = await DealCoinTransaction.create([{
        user: userId,
        booking: bookingId,
        transactionId: transactionId(bookingId, 'refund'),
        coins: debit.coins,
        type: 'refund',
        status: 'success',
        description: `${reason}: restored ${debit.coins} Deal Coins`,
        metadata: { reversesTransactionId: debit.transactionId },
      }], { session });
      outcome = { refunded: true, coins: debit.coins, transactionId: created[0].transactionId };
    });
  } catch (error) {
    if (error?.code !== 11000) throw error;
    const existing = await DealCoinTransaction.findOne({ booking: bookingId, type: 'refund' }).lean();
    if (!existing) throw error;
    outcome = { refunded: true, duplicate: true, coins: existing.coins, transactionId: existing.transactionId };
  } finally {
    await session.endSession();
  }
  return outcome;
};
