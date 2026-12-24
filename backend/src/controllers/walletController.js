import Wallet from '../models/Wallet.js';
import WalletTransaction from '../models/WalletTransaction.js';
import PaymentLog from '../models/PaymentLog.js';
import Payment from '../models/Payment.js';
import Notification from '../models/Notification.js';
import User from '../models/User.js';
import Coupon from '../models/Coupon.js';
import { catchAsync } from '../utils/catchAsync.js';
import { AppError } from '../utils/AppError.js';
import { sendWalletRechargeEmail } from '../services/emailService.js';
import { verifyPayuResponseHash } from '../services/paymentService.js';
import { getBookingWalletDebitTransactionId, isSameWalletDebitAmount } from '../services/walletPaymentService.js';

const generateTxnId = () => `TXN${Date.now()}${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

export const creditWallet = async ({ userId, paymentId, amount, gateway, gatewayOrderId, gatewayPaymentId, description, processedBy = 'callback', ip, userAgent }) => {
  const session = await Wallet.startSession();
  let result = null;

  await session.withTransaction(async () => {
    const existingTxn = await WalletTransaction.findOne({ payment: paymentId, status: 'success' }).session(session);
    if (existingTxn) {
      await PaymentLog.create([{
        payment: paymentId,
        user: userId,
        gateway,
        gatewayOrderId,
        gatewayPaymentId,
        amount,
        status: 'duplicate',
        errorMessage: 'Duplicate transaction prevented',
        ipAddress: ip,
        userAgent,
        processedBy,
      }], { session });
      result = { duplicate: true, walletTransaction: existingTxn };
      return;
    }

    let wallet = await Wallet.findOne({ user: userId }).session(session);
    if (!wallet) {
      wallet = await Wallet.create([{ user: userId }], { session });
      wallet = wallet[0];
    }

    const newBalance = wallet.balance + amount;

    await Wallet.findOneAndUpdate(
      { user: userId },
      { balance: newBalance },
      { session }
    );

    const txn = await WalletTransaction.create([{
      user: userId,
      wallet: wallet._id,
      transactionId: generateTxnId(),
      payuTxnId: gatewayPaymentId,
      payment: paymentId,
      amount,
      type: 'credit',
      status: 'success',
      description: description || 'Wallet top-up',
      processedAt: new Date(),
    }], { session });

    await PaymentLog.create([{
      payment: paymentId,
      user: userId,
      gateway,
      gatewayOrderId,
      gatewayPaymentId,
      amount,
      status: 'paid',
      hashVerified: true,
      hashMatch: true,
      ipAddress: ip,
      userAgent,
      processedBy,
    }], { session });

    await User.findByIdAndUpdate(userId, { walletBalance: newBalance }).session(session);

    await Notification.create([{
      user: userId,
      title: 'Wallet Recharge Successful',
      message: `₹${amount.toLocaleString('en-IN')} added to your wallet. New balance: ₹${newBalance.toLocaleString('en-IN')}`,
      type: 'payment',
      metadata: { transactionId: txn[0].transactionId, amount },
    }], { session });

    result = { duplicate: false, walletTransaction: txn[0], newBalance };
  });

  await session.endSession();
  return result;
};


/**
 * Debit a customer's wallet for a booking. The wallet update and ledger entry
 * are committed together; a conditional balance check prevents overdrafts.
 */
export const debitWalletForBooking = async ({ userId, bookingId, amount }) => {
  const debitAmount = Math.round(Number(amount) * 100) / 100;
  if (!Number.isFinite(debitAmount) || debitAmount <= 0) return { debited: 0, balance: null };
  const session = await Wallet.startSession();
  let result;
  try {
    await session.withTransaction(async () => {
      const user = await User.findById(userId).session(session);
      if (!user) throw new AppError('Customer account not found.', 404);

      // A booking may be retried by a worker, API retry or recovery job. The
      // same booking must never debit the customer's wallet more than once.
      const existingDebit = await WalletTransaction.findOne({
        user: userId,
        type: 'debit',
        status: 'success',
        'metadata.source': 'booking',
        'metadata.bookingId': String(bookingId),
      }).session(session);
      if (existingDebit) {
        if (!isSameWalletDebitAmount(existingDebit.amount, debitAmount)) {
          throw new AppError('This booking already has a wallet debit for a different amount. Manual reconciliation is required.', 409);
        }
        const currentWallet = await Wallet.findOne({ user: userId }).session(session);
        result = {
          debited: 0,
          duplicate: true,
          originalDebit: Number(existingDebit.amount),
          balance: currentWallet?.balance ?? null,
          transactionId: existingDebit.transactionId,
        };
        return;
      }

      let wallet = await Wallet.findOne({ user: userId }).session(session);
      if (!wallet) {
        const created = await Wallet.create([{
          user: userId,
          balance: Math.max(0, Number(user.walletBalance || 0)),
        }], { session });
        wallet = created[0];
      } else {
        // Older ServDeal builds sometimes updated User.walletBalance without
        // creating wallet-ledger rows. Reconcile only an empty ledger so that
        // existing customers do not lose their previously credited balance.
        const ledgerCount = await WalletTransaction.countDocuments({
          user: userId,
          status: 'success',
          type: { $in: ['credit', 'debit', 'refund'] },
        }).session(session);
        if (ledgerCount === 0 && Number(user.walletBalance || 0) > Number(wallet.balance || 0)) {
          wallet.balance = Math.max(0, Number(user.walletBalance || 0));
          await wallet.save({ session });
        }
      }
      const updated = await Wallet.findOneAndUpdate(
        { _id: wallet._id, balance: { $gte: debitAmount } },
        { $inc: { balance: -debitAmount } },
        { returnDocument: 'after', session }
      );
      if (!updated) throw new AppError('Insufficient wallet balance. Please refresh and try again.', 409);
      const transactionId = getBookingWalletDebitTransactionId(bookingId);
      await WalletTransaction.create([{
        user: userId, wallet: updated._id, transactionId, amount: debitAmount,
        type: 'debit', status: 'success',
        description: `Wallet payment for booking ${bookingId}`,
        metadata: { source: 'booking', bookingId: String(bookingId), withdrawable: false },
        processedAt: new Date(),
      }], { session });
      await User.findByIdAndUpdate(userId, { $inc: { walletBalance: -debitAmount } }, { session });
      result = { debited: debitAmount, balance: updated.balance, transactionId };
    });
  } finally {
    await session.endSession();
  }
  return result;
};

/** Refund a booking wallet debit exactly once after a failed/cancelled gateway payment. */
export const refundWalletForBooking = async ({ userId, bookingId, amount, reason = 'Online booking payment failed' }) => {
  const refundAmount = Math.round(Number(amount) * 100) / 100;
  if (!Number.isFinite(refundAmount) || refundAmount <= 0) return { refunded: 0 };
  const session = await Wallet.startSession();
  let result;
  try {
    await session.withTransaction(async () => {
      // This idempotency namespace is reserved for automated booking reversals.
      // Customer/admin refund transactions use their own refund IDs and cannot
      // suppress a legitimate failed-payment or provider-decline reversal.
      const source = 'booking_failure_refund';
      const transactionId = `BOOKING-REFUND-${bookingId}`;
      const existing = await WalletTransaction.findOne({
        user: userId,
        type: 'refund',
        status: 'success',
        $or: [
          { transactionId },
          { 'metadata.bookingId': String(bookingId), 'metadata.source': 'booking_failure_refund' },
        ],
      }).session(session);
      if (existing) {
        const wallet = await Wallet.findOne({ user: userId }).session(session);
        result = { refunded: 0, duplicate: true, balance: wallet?.balance ?? null };
        return;
      }
      let wallet = await Wallet.findOne({ user: userId }).session(session);
      if (!wallet) {
        const created = await Wallet.create([{ user: userId, balance: 0 }], { session });
        wallet = created[0];
      }
      const updated = await Wallet.findOneAndUpdate(
        { _id: wallet._id }, { $inc: { balance: refundAmount } }, { returnDocument: 'after', session }
      );
      await WalletTransaction.create([{
        user: userId, wallet: updated._id, transactionId, amount: refundAmount,
        type: 'refund', status: 'success', description: reason,
        metadata: { source, bookingId: String(bookingId), idempotencyKey: transactionId, withdrawable: false },
        processedAt: new Date(),
      }], { session });
      await User.findByIdAndUpdate(userId, { $inc: { walletBalance: refundAmount } }, { session });
      await Notification.create([{
        user: userId, title: 'Booking Wallet Refund',
        message: `₹${refundAmount.toLocaleString('en-IN')} has been returned to your wallet.`,
        type: 'payment', metadata: { transactionId, bookingId: String(bookingId), amount: refundAmount },
      }], { session });
      result = { refunded: refundAmount, balance: updated.balance, transactionId };
    });
  } finally {
    await session.endSession();
  }
  return result;
};

/** Reverse an automated booking-failure refund if PayU later confirms the charge was captured. */
export const reverseBookingFailureRefund = async ({ userId, bookingId }) => {
  const session = await Wallet.startSession();
  let result = { reversed: 0, duplicate: false };
  try {
    await session.withTransaction(async () => {
      const originalRefund = await WalletTransaction.findOne({
        user: userId,
        type: 'refund',
        status: 'success',
        'metadata.bookingId': String(bookingId),
        'metadata.source': 'booking_failure_refund',
      }).session(session);
      if (!originalRefund) return;

      const reversalId = `BOOKING-REFUND-REVERSAL-${bookingId}`;
      const existingReversal = await WalletTransaction.findOne({
        user: userId,
        type: 'debit',
        status: 'success',
        transactionId: reversalId,
      }).session(session);
      if (existingReversal) {
        const wallet = await Wallet.findOne({ user: userId }).session(session);
        result = { reversed: 0, duplicate: true, balance: wallet?.balance ?? null };
        return;
      }

      const amount = Math.round(Number(originalRefund.amount) * 100) / 100;
      if (!Number.isFinite(amount) || amount <= 0) return;
      let wallet = await Wallet.findOne({ user: userId }).session(session);
      if (!wallet) {
        const created = await Wallet.create([{ user: userId, balance: 0 }], { session });
        wallet = created[0];
      }
      const updated = await Wallet.findOneAndUpdate(
        { _id: wallet._id },
        { $inc: { balance: -amount } },
        { returnDocument: 'after', session }
      );
      await WalletTransaction.create([{
        user: userId,
        wallet: updated._id,
        transactionId: reversalId,
        amount,
        type: 'debit',
        status: 'success',
        description: `Reversal of booking wallet refund after PayU payment capture for ${bookingId}`,
        metadata: {
          source: 'booking_failure_refund_reversal',
          bookingId: String(bookingId),
          originalRefundTransactionId: originalRefund.transactionId,
          withdrawable: false,
        },
        processedAt: new Date(),
      }], { session });
      await User.findByIdAndUpdate(userId, { $inc: { walletBalance: -amount } }, { session });
      await Notification.create([{
        user: userId,
        title: 'Booking Payment Reconciled',
        message: `₹${amount.toLocaleString('en-IN')} wallet refund was reversed because PayU later confirmed the booking payment as captured.`,
        type: 'payment',
        metadata: { transactionId: reversalId, bookingId: String(bookingId), amount },
      }], { session });
      result = { reversed: amount, balance: updated.balance, transactionId: reversalId };
    });
  } finally {
    await session.endSession();
  }
  return result;
};

export const getWallet = catchAsync(async (req, res) => {
  let wallet = await Wallet.findOne({ user: req.user._id });
  if (!wallet) wallet = await Wallet.create({ user: req.user._id });

  const summary = await WalletTransaction.aggregate([
    { $match: { user: wallet.user, status: 'success' } },
    {
      $group: {
        _id: '$type',
        total: { $sum: '$amount' },
        count: { $sum: 1 },
      },
    },
  ]);

  const creditTotal = summary.find((s) => s._id === 'credit')?.total || 0;
  const debitTotal = summary.find((s) => s._id === 'debit')?.total || 0;

  res.json({
    success: true,
    data: {
      balance: wallet.balance,
      pendingBalance: wallet.pendingBalance,
      totalCredited: creditTotal,
      totalDebited: debitTotal,
      user: req.user._id,
    },
  });
});

export const getWalletTransactions = catchAsync(async (req, res) => {
  const { status, type, page = 1, limit = 20 } = req.query;
  const filter = { user: req.user._id };
  if (status) filter.status = status;
  if (type) filter.type = type;

  const skip = (Number(page) - 1) * Number(limit);

  const [transactions, total] = await Promise.all([
    WalletTransaction.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(Number(limit))
      .lean(),
    WalletTransaction.countDocuments(filter),
  ]);

  res.json({
    success: true,
    data: { transactions, total, page: Number(page), limit: Number(limit) },
  });
});

export const getWalletStats = catchAsync(async (req, res) => {
  const stats = await WalletTransaction.aggregate([
    {
      $group: {
        _id: null,
        totalVolume: { $sum: { $cond: [{ $eq: ['$status', 'success'] }, '$amount', 0] } },
        totalTransactions: { $sum: 1 },
        successfulCount: { $sum: { $cond: [{ $eq: ['$status', 'success'] }, 1, 0] } },
        failedCount: { $sum: { $cond: [{ $eq: ['$status', 'failed'] }, 1, 0] } },
        pendingCount: { $sum: { $cond: [{ $eq: ['$status', 'pending'] }, 1, 0] } },
      },
    },
  ]);

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayStats = await WalletTransaction.aggregate([
    { $match: { createdAt: { $gte: today }, status: 'success' } },
    { $group: { _id: null, total: { $sum: '$amount' }, count: { $sum: 1 } } },
  ]);

  res.json({
    success: true,
    data: {
      overall: stats[0] || { totalVolume: 0, totalTransactions: 0, successfulCount: 0, failedCount: 0, pendingCount: 0 },
      today: todayStats[0] || { total: 0, count: 0 },
    },
  });
});

export const getAllWalletTransactions = catchAsync(async (req, res) => {
  const { status, type, gateway, page = 1, limit = 50, search } = req.query;
  const filter = {};
  if (status) filter.status = status;
  if (type) filter.type = type;

  let userIds = [];
  if (search) {
    const users = await User.find({
      $or: [
        { name: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
        { phone: { $regex: search, $options: 'i' } },
      ],
    }).select('_id').lean();
    userIds = users.map((u) => u._id);
    filter.user = { $in: userIds };
  }

  const skip = (Number(page) - 1) * Number(limit);

  const [transactions, total] = await Promise.all([
    WalletTransaction.find(filter)
      .populate('user', 'name email phone')
      .populate('payment', 'gateway gatewayOrderId')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(Number(limit))
      .lean(),
    WalletTransaction.countDocuments(filter),
  ]);

  res.json({
    success: true,
    data: { transactions, total, page: Number(page), limit: Number(limit) },
  });
});

export const getPaymentLogs = catchAsync(async (req, res) => {
  const { status, gateway, page = 1, limit = 50 } = req.query;
  const filter = {};
  if (status) filter.status = status;
  if (gateway) filter.gateway = gateway;

  const skip = (Number(page) - 1) * Number(limit);

  const [logs, total] = await Promise.all([
    PaymentLog.find(filter)
      .populate('user', 'name email')
      .populate('payment', 'amount metadata')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(Number(limit))
      .lean(),
    PaymentLog.countDocuments(filter),
  ]);

  res.json({
    success: true,
    data: { logs, total, page: Number(page), limit: Number(limit) },
  });
});

export const getFailedPayments = catchAsync(async (req, res) => {
  const { page = 1, limit = 50 } = req.query;
  const skip = (Number(page) - 1) * Number(limit);

  const [logs, total] = await Promise.all([
    PaymentLog.find({ status: { $in: ['failed', 'duplicate'] } })
      .populate('user', 'name email phone')
      .populate('payment', 'amount metadata')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(Number(limit))
      .lean(),
    PaymentLog.countDocuments({ status: { $in: ['failed', 'duplicate'] } }),
  ]);

  res.json({
    success: true,
    data: { logs, total, page: Number(page), limit: Number(limit) },
  });
});


/**
 * Redeem the fixed ₹500 ServDeal test wallet promo.
 * The promo is limited to 100 total redemptions and one redemption per customer.
 */
export const redeemWalletPromo = catchAsync(async (req, res) => {
  const submittedCode = String(req.body.code || '').trim().toUpperCase();
  const promoCode = String(process.env.SERVDEAL_TEST_PROMO_CODE || 'SERVDEAL500TEST').trim().toUpperCase();
  if (!submittedCode || submittedCode !== promoCode) {
    throw new AppError('Invalid promo code.', 400);
  }

  const now = new Date();
  const promo = await Coupon.findOneAndUpdate(
    { code: promoCode },
    {
      $setOnInsert: {
        code: promoCode,
        title: 'ServDeal Wallet Testing Reward',
        description: 'One-time ₹500 wallet credit for testing.',
        discountType: 'flat',
        discountValue: 500,
        walletAmount: 500,
        isWalletTopup: true,
        isActive: true,
        usageLimit: 100,
        usedCount: 0,
        validFrom: now,
        validUntil: new Date('2027-01-31T23:59:59.999Z'),
      },
    },
    { returnDocument: 'after', upsert: true, setDefaultsOnInsert: true }
  );

  if (!promo.isWalletTopup || Number(promo.walletAmount) !== 500) {
    throw new AppError('This promo code is not configured for wallet testing.', 409);
  }

  const session = await Wallet.startSession();
  let outcome;
  try {
    await session.withTransaction(async () => {
      const claimedPromo = await Coupon.findOneAndUpdate(
        {
          _id: promo._id,
          isActive: true,
          isWalletTopup: true,
          validFrom: { $lte: now },
          validUntil: { $gte: now },
          usedCount: { $lt: promo.usageLimit || 100 },
          usedBy: { $ne: req.user._id },
        },
        { $inc: { usedCount: 1 }, $addToSet: { usedBy: req.user._id } },
        { returnDocument: 'after', session }
      );
      if (!claimedPromo) {
        const alreadyUsed = await Coupon.exists({ _id: promo._id, usedBy: req.user._id }).session(session);
        throw new AppError(alreadyUsed ? 'You have already used this promo code.' : 'This promo code has expired or reached its usage limit.', 400);
      }

      const amount = 500;
      const wallet = await Wallet.findOneAndUpdate(
        { user: req.user._id },
        { $inc: { balance: amount } },
        { returnDocument: 'after', upsert: true, setDefaultsOnInsert: true, session }
      );

      const transactionId = generateTxnId();
      await WalletTransaction.create([{
        user: req.user._id,
        wallet: wallet._id,
        transactionId,
        amount,
        type: 'credit',
        status: 'success',
        description: '₹500 ServDeal testing promo reward',
        metadata: { source: 'promo_code', promoCode, promoId: promo._id, testCredit: true, withdrawable: false },
        processedAt: now,
      }], { session });

      await User.findByIdAndUpdate(
        req.user._id,
        { $inc: { walletBalance: amount } },
        { session }
      );

      await Notification.create([{
        user: req.user._id,
        title: '₹500 Promo Wallet Credit',
        message: '₹500 testing reward has been added to your ServDeal wallet.',
        type: 'payment',
        metadata: { transactionId, amount, promoCode },
      }], { session });

      outcome = { amount, balance: wallet.balance, transactionId };
    });
  } finally {
    await session.endSession();
  }

  res.json({ success: true, message: '₹500 promo credit added successfully.', data: outcome });
});
