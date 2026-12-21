import Refund from '../models/Refund.js';
import Booking from '../models/Booking.js';
import Wallet from '../models/Wallet.js';
import WalletTransaction from '../models/WalletTransaction.js';
import User from '../models/User.js';
import { catchAsync } from '../utils/catchAsync.js';
import { AppError } from '../utils/AppError.js';

const money = (value) => Math.round(Number(value || 0) * 100) / 100;

export const requestRefund = catchAsync(async (req, res) => {
  const { bookingId, reason } = req.body;
  const booking = await Booking.findOne({ _id: bookingId, customer: req.user._id });
  if (!booking) throw new AppError('Booking not found', 404);
  if (booking.status === 'completed' || booking.status === 'paid') {
    throw new AppError('Completed services cannot be refunded through this request.', 400);
  }
  if (booking.paymentStatus !== 'paid' && booking.advancePaymentStatus !== 'paid') {
    throw new AppError('Refund is available only after the booking payment is confirmed.', 409);
  }

  const refundableAmount = money(
    Number(booking.walletPaidAmount || 0) + Number(booking.onlinePaidAmount || 0)
    || Number(booking.advanceAmount || 0)
  );
  const previousRefunds = await Refund.aggregate([
    { $match: { booking: booking._id, user: req.user._id, status: { $in: ['approved', 'processing', 'completed'] } } },
    { $group: { _id: null, total: { $sum: '$amount' } } },
  ]);
  const remainingRefundable = money(refundableAmount - Number(previousRefunds[0]?.total || 0));
  const requestedAmount = req.body.amount == null || req.body.amount === ''
    ? remainingRefundable
    : money(req.body.amount);
  if (!Number.isFinite(requestedAmount) || requestedAmount <= 0 || requestedAmount > remainingRefundable) {
    throw new AppError(`Refund amount must be between ₹0.01 and ₹${remainingRefundable.toFixed(2)}.`, 400);
  }

  const existing = await Refund.findOne({
    booking: bookingId,
    user: req.user._id,
    status: { $in: ['pending', 'approved', 'processing'] },
  });
  if (existing) throw new AppError('Refund already requested for this booking', 409);

  const refund = await Refund.create({
    user: req.user._id,
    booking: bookingId,
    amount: requestedAmount,
    reason: String(reason || 'Customer refund request').slice(0, 1000),
    status: 'pending',
    refundMethod: 'wallet',
    metadata: { refundableAmount, previouslyRefunded: money(previousRefunds[0]?.total), walletPaidAmount: money(booking.walletPaidAmount), onlinePaidAmount: money(booking.onlinePaidAmount) },
  });

  res.status(201).json({ success: true, data: refund });
});

export const getMyRefunds = catchAsync(async (req, res) => {
  const { status, page = 1, limit = 20 } = req.query;
  const filter = { user: req.user._id };
  if (status && status !== 'all') filter.status = status;

  const [refunds, total] = await Promise.all([
    Refund.find(filter)
      .populate('booking', 'bookingId estimatedAmount service status')
      .sort('-createdAt')
      .skip((page - 1) * limit)
      .limit(Number(limit)),
    Refund.countDocuments(filter),
  ]);

  res.json({
    success: true,
    data: refunds,
    pagination: { page: Number(page), limit: Number(limit), total, pages: Math.ceil(total / limit) },
  });
});

export const approveRefund = catchAsync(async (req, res) => {
  const refund = await Refund.findOneAndUpdate(
    { _id: req.params.id, status: 'pending' },
    { $set: { status: 'approved', approvedBy: req.user._id, approvedAt: new Date() } },
    { new: true }
  );
  if (!refund) throw new AppError('Refund not found or already processed.', 409);
  res.json({ success: true, data: refund });
});

export const processRefund = catchAsync(async (req, res) => {
  const session = await Wallet.startSession();
  let outcome;
  try {
    await session.withTransaction(async () => {
      // Claim once. If any ledger/balance write fails, the transaction rolls back
      // and the refund remains approved for a safe retry.
      const refund = await Refund.findOneAndUpdate(
        { _id: req.params.id, status: 'approved' },
        { $set: { status: 'processing' } },
        { new: true, session }
      );
      if (!refund) throw new AppError('Refund must be approved and not already processed.', 409);

      const amount = money(refund.amount);
      if (amount <= 0) throw new AppError('Invalid refund amount.', 400);
      const wallet = await Wallet.findOneAndUpdate(
        { user: refund.user },
        { $inc: { balance: amount } },
        { new: true, upsert: true, setDefaultsOnInsert: true, session }
      );
      const transactionId = `REF-${Date.now()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
      const [txn] = await WalletTransaction.create([{
        user: refund.user,
        wallet: wallet._id,
        transactionId,
        amount,
        type: 'refund',
        status: 'success',
        description: `Refund for booking ${refund.booking}`,
        metadata: { refundId: refund._id, bookingId: String(refund.booking), withdrawable: false },
        processedAt: new Date(),
      }], { session });

      await User.findByIdAndUpdate(refund.user, { $inc: { walletBalance: amount } }, { session });
      const completed = await Refund.findOneAndUpdate(
        { _id: refund._id, status: 'processing' },
        { $set: { status: 'completed', processedAt: new Date(), completedAt: new Date(), walletTransaction: txn._id } },
        { new: true, session }
      );
      if (!completed) throw new AppError('Refund status changed during processing.', 409);

      await Booking.findByIdAndUpdate(
        refund.booking,
        { $set: { paymentStatus: 'refunded', advancePaymentStatus: 'refunded', finalPaymentStatus: 'refunded' } },
        { session }
      );
      outcome = { refund: completed, newBalance: wallet.balance };
    });
  } finally {
    await session.endSession();
  }

  res.json({ success: true, data: outcome });
});

export const getAdminRefunds = catchAsync(async (req, res) => {
  const { status, page = 1, limit = 50 } = req.query;
  const filter = {};
  if (status && status !== 'all') filter.status = status;

  const [refunds, total] = await Promise.all([
    Refund.find(filter)
      .populate('user', 'name email phone')
      .populate('booking', 'bookingId estimatedAmount service status')
      .sort('-createdAt')
      .skip((page - 1) * limit)
      .limit(Number(limit)),
    Refund.countDocuments(filter),
  ]);

  res.json({
    success: true,
    data: refunds,
    pagination: { page: Number(page), limit: Number(limit), total, pages: Math.ceil(total / limit) },
  });
});
