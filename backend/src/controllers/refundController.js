import mongoose from 'mongoose';
import Refund from '../models/Refund.js';
import Booking from '../models/Booking.js';
import Wallet from '../models/Wallet.js';
import WalletTransaction from '../models/WalletTransaction.js';
import User from '../models/User.js';
import { catchAsync } from '../utils/catchAsync.js';
import { AppError } from '../utils/AppError.js';

export const requestRefund = catchAsync(async (req, res) => {
  const { bookingId, reason } = req.body;
  if (!mongoose.isValidObjectId(bookingId)) throw new AppError('Invalid booking.', 400);
  const session = await mongoose.startSession();
  let refund;
  try {
    await session.withTransaction(async () => {
      const booking = await Booking.findOne({ _id: bookingId, customer: req.user._id }).session(session);
      if (!booking) throw new AppError('Booking not found', 404);
      if (['completed', 'paid'].includes(booking.status)) throw new AppError('Completed services cannot be refunded through this request.', 400);
      const advancePaid = Math.round(Math.max(
        Number(booking.walletPaidAmount || 0) + Number(booking.onlinePaidAmount || 0),
        Number(booking.advanceAmount || 0)
      ) * 100) / 100;
      const finalPaid = booking.finalPaymentStatus === 'paid'
        ? Math.max(0, Number(booking.finalAmount || 0) - Number(booking.advanceAmount || 0)) : 0;
      const collected = Math.round((advancePaid + finalPaid) * 100) / 100;
      if (collected <= 0 || !['paid'].includes(booking.paymentStatus) && !['paid'].includes(booking.advancePaymentStatus) && booking.finalPaymentStatus !== 'paid') {
        throw new AppError('Refund is available only after confirmed payment.', 409);
      }
      const amount = req.body.amount == null || req.body.amount === ''
        ? Math.round((collected - Number(booking.refundedAmount || 0) - Number(booking.refundReservedAmount || 0)) * 100) / 100
        : Math.round(Number(req.body.amount) * 100) / 100;
      if (!Number.isFinite(amount) || amount <= 0) throw new AppError('Refund amount must be greater than zero.', 400);
      const reservation = await Booking.findOneAndUpdate({
        _id: booking._id,
        $expr: { $lte: [
          { $add: [{ $ifNull: ['$refundedAmount', 0] }, { $ifNull: ['$refundReservedAmount', 0] }, amount] },
          collected,
        ] },
      }, { $inc: { refundReservedAmount: amount } }, { new: true, session });
      if (!reservation) throw new AppError('Requested refund exceeds the remaining refundable amount.', 409);
      const existing = await Refund.findOne({
        booking: booking._id, user: req.user._id,
        status: { $in: ['pending', 'approved', 'processing'] },
      }).session(session);
      if (existing) throw new AppError('Refund already requested for this booking.', 409);
      const [created] = await Refund.create([{
        user: req.user._id, booking: booking._id, payment: booking.payment,
        amount, reason: String(reason || 'Customer refund request').slice(0, 1000),
        status: 'pending', refundMethod: 'wallet',
        metadata: { source: 'customer_request', collectedAmount: collected },
      }], { session });
      refund = created;
    });
  } finally {
    await session.endSession();
  }
  res.status(201).json({ success: true, data: refund });
});

export const getMyRefunds = catchAsync(async (req, res) => {
  const { status, page = 1, limit = 20 } = req.query;
  const filter = { user: req.user._id };
  if (status && status !== 'all') filter.status = status;

  const [refunds, total] = await Promise.all([
    Refund.find(filter)
      .populate('booking', 'bookingId amount service status')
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
  const refund = await Refund.findById(req.params.id);
  if (!refund) throw new AppError('Refund not found', 404);
  if (refund.status !== 'pending') throw new AppError('Refund already processed', 400);

  refund.status = 'approved';
  refund.approvedBy = req.user._id;
  refund.approvedAt = new Date();
  await refund.save();

  res.json({ success: true, data: refund });
});

export const processRefund = catchAsync(async (req, res) => {
  const session = await mongoose.startSession();
  let outcome;
  try {
    await session.withTransaction(async () => {
      const refund = await Refund.findOneAndUpdate(
        { _id: req.params.id, status: 'approved' },
        { $set: { status: 'processing' } }, { new: true, session }
      );
      if (!refund) throw new AppError('Refund must be approved and not already processed.', 409);
      const amount = Math.round(Number(refund.amount) * 100) / 100;
      if (!Number.isFinite(amount) || amount <= 0) throw new AppError('Invalid refund amount.', 400);
      const booking = await Booking.findOneAndUpdate(
        { _id: refund.booking, refundReservedAmount: { $gte: amount } },
        { $inc: { refundReservedAmount: -amount, refundedAmount: amount } },
        { new: true, session }
      );
      if (!booking) throw new AppError('Refund reservation is missing; no wallet credit was issued.', 409);
      const wallet = await Wallet.findOneAndUpdate(
        { user: refund.user }, { $inc: { balance: amount } },
        { new: true, upsert: true, setDefaultsOnInsert: true, session }
      );
      const transactionId = `REFUND-${refund._id}`;
      const [txn] = await WalletTransaction.create([{
        user: refund.user, wallet: wallet._id, transactionId, amount,
        type: 'refund', status: 'success',
        description: `Customer refund for booking ${refund.booking}`,
        metadata: { source: 'customer_refund', refundId: String(refund._id), bookingId: String(refund.booking), idempotencyKey: transactionId, withdrawable: false },
        processedAt: new Date(),
      }], { session });
      await User.findByIdAndUpdate(refund.user, { $inc: { walletBalance: amount } }, { session });
      const advancePaid = Math.round(Math.max(
        Number(booking.walletPaidAmount || 0) + Number(booking.onlinePaidAmount || 0),
        Number(booking.advanceAmount || 0)
      ) * 100) / 100;
      const finalPaid = booking.finalPaymentStatus === 'paid'
        ? Math.max(0, Number(booking.finalAmount || 0) - Number(booking.advanceAmount || 0)) : 0;
      const totalPaid = Math.round((advancePaid + finalPaid) * 100) / 100;
      const totalRefunded = Math.round(Number(booking.refundedAmount || 0) * 100) / 100;
      const statusUpdate = {};
      if (totalRefunded >= advancePaid) statusUpdate.advancePaymentStatus = 'refunded';
      if (totalRefunded >= totalPaid) statusUpdate.paymentStatus = 'refunded';
      if (finalPaid > 0 && totalRefunded >= totalPaid) statusUpdate.finalPaymentStatus = 'refunded';
      if (Object.keys(statusUpdate).length) await Booking.updateOne({ _id: booking._id }, { $set: statusUpdate }, { session });
      const completed = await Refund.findOneAndUpdate(
        { _id: refund._id, status: 'processing' },
        { $set: { status: 'completed', processedAt: new Date(), completedAt: new Date(), walletTransaction: txn._id } },
        { new: true, session }
      );
      if (!completed) throw new AppError('Refund status changed during processing.', 409);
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
      .populate('booking', 'bookingId amount service')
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
