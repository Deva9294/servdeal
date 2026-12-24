import Payment from '../models/Payment.js';
import Booking from '../models/Booking.js';
import Provider from '../models/Provider.js';
import Notification from '../models/Notification.js';
import { creditWallet, refundWalletForBooking, reverseBookingFailureRefund } from './walletController.js';
import { catchAsync } from '../utils/catchAsync.js';
import { AppError } from '../utils/AppError.js';
import {
  buildPayuPayload,
  verifyPayuResponseHash,
  isPayuConfigured,
  generatePayuCheckoutProHash,
  verifyPayuTransaction,
} from '../services/paymentService.js';
import { getBookingPaymentFailurePatch, PAYU_RETRYABLE_STATUSES } from '../services/paymentStateService.js';
import { getActualBookingAdvanceCollected } from '../services/walletPaymentService.js';

// Generate a native CheckoutPro SDK hash for the authenticated user's pending payment.
export const generateCheckoutProHash = catchAsync(async (req, res) => {
  const { paymentId, hashName, hashString, postSalt = '', hashType = 'V1' } = req.body || {};
  if (!paymentId || !hashName || !hashString) {
    throw new AppError('paymentId, hashName and hashString are required.', 400);
  }
  const payment = await Payment.findOne({
    _id: paymentId,
    user: req.user._id,
    gateway: 'payu',
    status: 'created',
  });
  if (!payment) throw new AppError('Pending PayU payment not found for this account.', 404);
  if (Date.now() - new Date(payment.createdAt).getTime() > 30 * 60 * 1000) {
    throw new AppError('This PayU payment session has expired. Create a new payment order.', 409);
  }

  let hash;
  try {
    hash = generatePayuCheckoutProHash({ hashName, hashString, payment, expectedEmail: req.user.email, postSalt, hashType });
  } catch (error) {
    throw new AppError(error.message || 'Unable to generate PayU CheckoutPro hash.', 400);
  }
  res.set('Cache-Control', 'no-store');
  res.json({ success: true, hashName, hash });
});

// Create PayU order for a completed booking (post-service payment)
const pushPaymentTimeline = (booking, note) => {
  const exists = booking.timeline?.some((entry) => entry.note === note);
  if (!exists) booking.timeline.push({ status: 'paid', note });
};

const notifyProviderOfPaidBooking = async (req, booking, payment) => {
  if (payment.metadata?.paymentStage !== 'final' && Number(booking.walletPaidAmount || 0) > 0) {
    await reverseBookingFailureRefund({ userId: payment.user, bookingId: booking._id });
  }
  if (payment.metadata?.paymentStage === 'final' || booking.status !== 'pending') return;
  const provider = await Provider.findById(booking.provider);
  if (!provider?.user) return;
  const claimed = await Payment.findOneAndUpdate(
    { _id: payment._id, 'metadata.providerNotificationSentAt': { $exists: false } },
    { $set: { 'metadata.providerNotificationSentAt': new Date() } },
    { returnDocument: 'after' }
  );
  if (!claimed) return;
  await Notification.create({
    user: provider.user,
    title: 'New Paid Booking Request',
    message: `New booking ${booking.bookingId} for ${booking.category}`,
    type: 'booking',
  });
  req.app.get('io')?.to(`user:${provider.user}`).emit('booking:new', { bookingId: booking._id });
};

const applyBookingPaymentFailure = async (payment) => {
  if (payment.metadata?.purpose !== 'booking') return null;
  const paymentStage = payment.metadata?.paymentStage || 'advance';
  const patch = getBookingPaymentFailurePatch(paymentStage);
  if (!patch) return null;

  const booking = await Booking.findById(payment.metadata?.bookingId);
  if (!booking) return null;
  if (paymentStage === 'advance' && (booking.advancePaymentStatus === 'paid' || booking.paymentStatus === 'paid')) return booking;
  if (paymentStage === 'final' && booking.finalPaymentStatus === 'paid') return booking;

  if (paymentStage === 'advance' && Number(booking.walletPaidAmount || 0) > 0) {
    await refundWalletForBooking({
      userId: payment.user,
      bookingId: booking._id,
      amount: booking.walletPaidAmount,
      reason: `Wallet refund for failed booking ${booking.bookingId}`,
    });
  }

  Object.assign(booking, patch);
  const note = paymentStage === 'final'
    ? 'Final PayU payment failed.'
    : 'Advance PayU payment failed; wallet contribution refunded where applicable.';
  booking.timeline ||= [];
  if (!booking.timeline.some((entry) => entry.note === note)) {
    booking.timeline.push({ status: booking.status, note });
  }
  await booking.save();
  return booking;
};

export const createOrder = catchAsync(async (req, res) => {
  const { bookingId, purpose = 'booking' } = req.body;

  // Wallet top-ups are standalone payments and do not require a booking.
  if (purpose === 'wallet') {
    const amount = Number(req.body.amount);
    if (!Number.isFinite(amount) || amount < 1 || amount > 100000) {
      throw new AppError('Enter a wallet top-up amount between ₹1 and ₹1,00,000.', 400);
    }
    if (!isPayuConfigured()) throw new AppError('PayU is not configured', 503);
    const payment = await Payment.create({
      user: req.user._id,
      amount: Math.round(amount * 100) / 100,
      gateway: 'payu',
      gatewayOrderId: 'SD' + Date.now() + Math.random().toString(36).slice(2, 10).toUpperCase(),
      status: 'created',
      invoiceNumber: 'WAL-INV-' + Date.now(),
      metadata: { purpose: 'wallet' },
    });
    const payuPayload = buildPayuPayload({
      amount: payment.amount,
      txnid: payment.gatewayOrderId,
      productinfo: 'ServDeal Wallet Top-up',
      firstname: req.user.name || 'Customer',
      email: req.user.email || '',
      phone: req.user.phone || '',
      purpose: 'wallet',
      paymentId: String(payment._id),
    });
    return res.json({ success: true, gateway: 'payu', paymentId: payment._id, amount: payment.amount, payu: payuPayload });
  }

  if (!bookingId) throw new AppError('bookingId is required', 400);

  const booking = await Booking.findById(bookingId);
  if (!booking) throw new AppError('Booking not found', 404);
  if (String(booking.customer) !== String(req.user._id)) {
    throw new AppError('Not your booking', 403);
  }
  if (booking.status !== 'completed') {
    throw new AppError('Final payment is available after the service is completed.', 400);
  }
  if (booking.status === 'cancelled') {
    throw new AppError('Booking is cancelled', 400);
  }

  const advancePaid = booking.advancePaymentStatus === 'paid' || booking.paymentStatus === 'paid';
  if (!advancePaid) throw new AppError('Booking advance payment is not confirmed.', 400);

  const finalAlreadyPaid = booking.finalPaymentStatus === 'paid'
    || await Payment.exists({ booking: booking._id, status: 'paid', 'metadata.paymentStage': 'final' });
  if (finalAlreadyPaid) throw new AppError('Final payment already completed for this booking.', 400);

  const totalAmount = Number(booking.finalAmount ?? booking.estimatedAmount ?? 0);
  const advanceAmount = getActualBookingAdvanceCollected(booking);
  const payAmount = Math.round(Math.max(0, totalAmount - advanceAmount) * 100) / 100;
  if (payAmount < 1) throw new AppError('No outstanding balance remains for this booking.', 400);
  if (!isPayuConfigured()) throw new AppError('PayU is not configured', 503);

  const pendingPayment = await Payment.findOne({
    booking: booking._id,
    status: 'created',
    'metadata.paymentStage': 'final',
  }).sort('-createdAt');

  const payment = pendingPayment || await Payment.create({
    booking: booking._id,
    user: req.user._id,
    amount: payAmount,
    gateway: 'payu',
    gatewayOrderId: `SD${Date.now()}${Math.random().toString(36).slice(2, 10).toUpperCase()}`,
    status: 'created',
    invoiceNumber: `INV-${Date.now()}`,
    metadata: { purpose: 'booking', paymentStage: 'final', bookingId: String(booking._id) },
  });

  if (Number(payment.amount).toFixed(2) !== payAmount.toFixed(2)) {
    throw new AppError('A previous payment attempt has a different balance. Contact support before retrying.', 409);
  }

  const payuPayload = buildPayuPayload({
    amount: payAmount,
    txnid: payment.gatewayOrderId,
    productinfo: `Final balance for booking ${booking.bookingId}`,
    firstname: req.user.name || 'Customer',
    email: req.user.email || '',
    phone: req.user.phone || '',
    purpose: 'booking_final',
    bookingId: String(booking._id),
    paymentId: String(payment._id),
  });

  res.json({
    success: true,
    gateway: 'payu',
    paymentId: payment._id,
    bookingId: booking._id,
    amount: payAmount,
    payu: payuPayload,
  });
});

// Verify PayU payment (API endpoint after redirect)
export const getPaymentStatus = catchAsync(async (req, res) => {
  const payment = await Payment.findOne({
    _id: req.params.paymentId,
    user: req.user._id,
    gateway: 'payu',
  }).select('_id amount status gateway createdAt updatedAt metadata');
  if (!payment) throw new AppError('PayU payment not found for this account.', 404);
  res.set('Cache-Control', 'no-store');
  res.json({
    success: true,
    data: {
      paymentId: payment._id,
      amount: payment.amount,
      status: payment.status,
      gateway: payment.gateway,
      createdAt: payment.createdAt,
      updatedAt: payment.updatedAt,
      bookingId: payment.metadata?.bookingId || null,
    },
  });
});

export const reconcilePayuPayment = catchAsync(async (req, res) => {
  const payment = await Payment.findOne({
    _id: req.params.paymentId,
    user: req.user._id,
    gateway: 'payu',
  });
  if (!payment) throw new AppError('PayU payment not found for this account.', 404);
  // Reconcile even when the Payment row is already marked paid. The database status
  // update and downstream fulfillment (wallet ledger credit / booking update) are
  // separate operations; a prior request may have crashed between them. Fulfillment
  // helpers are idempotent, so replaying PayU's authoritative result safely repairs it.
  const verification = await verifyPayuTransaction(String(payment.gatewayOrderId));
  if (!verification.found) {
    return res.json({
      success: true,
      data: { paymentId: payment._id, status: payment.status, message: verification.message },
    });
  }

  const details = verification.details;
  const verifiedAmount = Number(details.amt ?? details.amount ?? details.transaction_amount);
  if (!Number.isFinite(verifiedAmount) || verifiedAmount.toFixed(2) !== Number(payment.amount).toFixed(2)) {
    throw new AppError('PayU verified amount does not match the stored payment.', 409);
  }

  const gatewayStatus = String(details.status || '').toLowerCase();
  const unmappedStatus = String(details.unmappedstatus || '').toLowerCase();
  const isCaptured = gatewayStatus === 'success' && unmappedStatus === 'captured';

  if (isCaptured) {
    let paidPayment = await Payment.findOneAndUpdate(
      { _id: payment._id, status: { $in: PAYU_RETRYABLE_STATUSES } },
      { $set: { status: 'paid', gatewayPaymentId: String(details.mihpayid || '') } },
      { returnDocument: 'after' }
    );
    if (!paidPayment) paidPayment = await Payment.findById(payment._id);
    if (!paidPayment || paidPayment.status !== 'paid') {
      throw new AppError('PayU transaction could not be reconciled.', 409);
    }

    if (paidPayment.metadata?.purpose === 'wallet') {
      await creditWallet({
        userId: paidPayment.user, paymentId: paidPayment._id, amount: Number(paidPayment.amount),
        gateway: 'payu', gatewayOrderId: paidPayment.gatewayOrderId,
        gatewayPaymentId: String(details.mihpayid || ''),
        description: 'Wallet top-up via PayU', processedBy: 'payu_reconcile',
        ip: req.ip, userAgent: req.get('user-agent'),
      });
      return res.json({ success: true, data: { paymentId: paidPayment._id, status: 'paid', amount: paidPayment.amount } });
    }

    const booking = await Booking.findById(paidPayment.metadata?.bookingId);
    if (!booking) throw new AppError('Booking not found for the verified payment.', 404);
    if (paidPayment.metadata?.paymentStage !== 'final') {
      booking.deletedAt = null;
      booking.deletedBy = null;
      booking.deletionReason = '';
      booking.advancePaymentStatus = 'paid';
      booking.paymentStatus = 'paid';
    } else {
      booking.finalPaymentStatus = 'paid';
    }
    booking.payuTxnId = String(details.mihpayid || '');
    pushPaymentTimeline(booking, paidPayment.metadata?.paymentStage === 'final'
      ? 'Final balance received via PayU verification'
      : 'Advance payment received via PayU verification');
    await booking.save();
    await notifyProviderOfPaidBooking(req, booking, paidPayment);
    return res.json({ success: true, data: { paymentId: paidPayment._id, status: 'paid', amount: paidPayment.amount, bookingId: booking._id } });
  }

  if (gatewayStatus === 'failure' || unmappedStatus === 'failed') {
    const failedPayment = await Payment.findOneAndUpdate(
      { _id: payment._id, status: { $in: PAYU_RETRYABLE_STATUSES } },
      { $set: { status: 'failed', gatewayPaymentId: String(details.mihpayid || '') } },
      { returnDocument: 'after' }
    );
    if (failedPayment) await applyBookingPaymentFailure(failedPayment);
    const latest = await Payment.findById(payment._id);
    return res.json({ success: true, data: { paymentId: payment._id, status: latest?.status || 'failed', amount: payment.amount } });
  }

  return res.json({
    success: true,
    data: { paymentId: payment._id, status: 'created', message: 'PayU has not captured this transaction yet.' },
  });
});

export const verifyPayment = catchAsync(async (req, res) => {
  const valid = verifyPayuResponseHash(req.body);
  if (!valid) throw new AppError('Payment verification failed — invalid signature', 400);

  const { txnid, mihpayid, status, amount } = req.body;
  let payment = await Payment.findOne({ gatewayOrderId: String(txnid), gateway: 'payu' });
  if (!payment) throw new AppError('Payment record not found', 404);
  if (String(payment.user) !== String(req.user._id)) {
    throw new AppError('This PayU transaction does not belong to the signed-in account.', 403);
  }
  if (Number(amount).toFixed(2) !== Number(payment.amount).toFixed(2)) {
    throw new AppError('Payment amount does not match the order.', 400);
  }

  if (status !== 'success') {
    const failedPayment = await Payment.findOneAndUpdate(
      { _id: payment._id, status: { $in: PAYU_RETRYABLE_STATUSES } },
      { $set: { status: 'failed', gatewayPaymentId: String(mihpayid || '') } },
      { returnDocument: 'after' }
    );
    if (!failedPayment) {
      const latest = await Payment.findById(payment._id);
      if (latest?.status === 'paid') {
        return res.json({ success: true, data: { payment: latest }, ignoredFailureCallback: true });
      }
      return res.json({ success: false, status: latest?.status || status, payment: latest });
    }
    await applyBookingPaymentFailure(failedPayment);
    return res.json({ success: false, status, payment: failedPayment });
  }

  if (payment.status !== 'paid') {
    const claimed = await Payment.findOneAndUpdate(
      { _id: payment._id, status: { $in: PAYU_RETRYABLE_STATUSES } },
      { $set: { status: 'paid', gatewayPaymentId: String(mihpayid || '') } },
      { returnDocument: 'after' }
    );
    if (!claimed) {
      const latest = await Payment.findById(payment._id);
      if (latest?.status !== 'paid') throw new AppError('Payment could not be confirmed.', 409);
      payment = latest;
    } else {
      payment = claimed;
    }
  }

  if (payment.metadata?.purpose === 'wallet') {
    const walletResult = await creditWallet({
      userId: payment.user, paymentId: payment._id, amount: Number(payment.amount),
      gateway: 'payu', gatewayOrderId: payment.gatewayOrderId, gatewayPaymentId: String(mihpayid || ''),
      description: 'Wallet top-up via PayU', processedBy: 'payu_verify', ip: req.ip, userAgent: req.get('user-agent'),
    });
    return res.json({ success: true, data: { payment, wallet: walletResult } });
  }

  const booking = await Booking.findById(payment.metadata?.bookingId);
  if (!booking) throw new AppError('Booking not found', 404);
  // A delayed success callback can arrive after the customer hid a failed attempt.
  // Restore the booking to history because money was actually received.
  if (payment.metadata?.paymentStage !== 'final') {
    booking.deletedAt = null;
    booking.deletedBy = null;
    booking.deletionReason = '';
  }
  if (payment.metadata?.paymentStage === 'final') {
    booking.finalPaymentStatus = 'paid';
  } else {
    booking.advancePaymentStatus = 'paid';
    booking.paymentStatus = 'paid';
  }
  booking.payuTxnId = String(mihpayid || '');
  pushPaymentTimeline(booking, payment.metadata?.paymentStage === 'final'
    ? 'Final balance received via PayU'
    : 'Advance payment received via PayU');
  await booking.save();
  await notifyProviderOfPaidBooking(req, booking, payment);

  res.json({ success: true, data: { booking, payment } });
});

// PayU webhook / callback handler
export const payuCallback = catchAsync(async (req, res) => {
  const payload = req.method === 'GET' ? req.query : req.body;
  const valid = verifyPayuResponseHash(payload);
  const clientUrl = process.env.CLIENT_URL || 'http://localhost:3000';
  const { status, txnid, mihpayid } = payload;

  if (!valid) {
    return res.redirect(`${clientUrl}/dashboard?payment=failed`);
  }

  const payment = await Payment.findOne({ gatewayOrderId: String(txnid) });
  if (!payment) {
    return res.redirect(`${clientUrl}/dashboard?payment=failed`);
  }

  // A valid PayU hash is necessary but also bind the callback to the exact stored amount.
  if (Number(payload.amount).toFixed(2) !== Number(payment.amount).toFixed(2)) {
    return res.redirect(`${clientUrl}/dashboard?payment=failed`);
  }

  // PayU may retry callbacks. Do not duplicate booking notifications or timeline events.
  if (payment.status === 'paid') {
    if (payment.metadata?.purpose === 'wallet') {
      await creditWallet({ userId: payment.user, paymentId: payment._id, amount: Number(payment.amount), gateway: 'payu', gatewayOrderId: payment.gatewayOrderId, gatewayPaymentId: String(mihpayid || payment.gatewayPaymentId || ''), description: 'Wallet top-up via PayU', processedBy: 'payu_callback_retry', ip: req.ip, userAgent: req.get('user-agent') });
      return res.redirect(clientUrl + '/dashboard/wallet?payment=success');
    }
    const existingBooking = await Booking.findById(payment.metadata?.bookingId);
    return existingBooking
      ? res.redirect(`${clientUrl}/dashboard/bookings/${existingBooking._id}?payment=success`)
      : res.redirect(`${clientUrl}/dashboard?payment=failed`);
  }

  if (status !== 'success') {
    const failedPayment = await Payment.findOneAndUpdate(
      { _id: payment._id, status: { $in: PAYU_RETRYABLE_STATUSES } },
      { $set: { status: 'failed', gatewayPaymentId: String(mihpayid || '') } },
      { returnDocument: 'after' }
    );
    if (!failedPayment) {
      const latest = await Payment.findById(payment._id);
      if (latest?.status === 'paid') {
        if (payment.metadata?.purpose === 'wallet') {
          await creditWallet({
            userId: payment.user, paymentId: payment._id, amount: Number(payment.amount),
            gateway: 'payu', gatewayOrderId: payment.gatewayOrderId,
            gatewayPaymentId: String(mihpayid || latest.gatewayPaymentId || ''),
            description: 'Wallet top-up via PayU', processedBy: 'payu_callback_failure_race',
            ip: req.ip, userAgent: req.get('user-agent'),
          });
          return res.redirect(`${clientUrl}/dashboard/wallet?payment=success`);
        }
        const paidBooking = await Booking.findById(payment.metadata?.bookingId);
        return paidBooking
          ? res.redirect(`${clientUrl}/dashboard/bookings/${paidBooking._id}?payment=success`)
          : res.redirect(`${clientUrl}/dashboard?payment=failed`);
      }
      return res.redirect(`${clientUrl}/dashboard?payment=failed`);
    }
    await applyBookingPaymentFailure(failedPayment);
    return res.redirect(`${clientUrl}/dashboard?payment=failed`);
  }

  const claimedPayment = await Payment.findOneAndUpdate(
    { _id: payment._id, status: { $in: PAYU_RETRYABLE_STATUSES } },
    { $set: { status: 'paid', gatewayPaymentId: String(mihpayid || '') } },
    { returnDocument: 'after' }
  );

  // Another concurrent callback may have completed this transaction first.
  if (!claimedPayment) {
    const latestPayment = await Payment.findById(payment._id);
    if (latestPayment?.status === 'paid' && payment.metadata?.purpose === 'wallet') {
      await creditWallet({ userId: payment.user, paymentId: payment._id, amount: Number(payment.amount), gateway: 'payu', gatewayOrderId: payment.gatewayOrderId, gatewayPaymentId: String(mihpayid || latestPayment.gatewayPaymentId || ''), description: 'Wallet top-up via PayU', processedBy: 'payu_callback_race', ip: req.ip, userAgent: req.get('user-agent') });
      return res.redirect(clientUrl + '/dashboard/wallet?payment=success');
    }
    const existingBooking = await Booking.findById(payment.metadata?.bookingId);
    return latestPayment?.status === 'paid' && existingBooking
      ? res.redirect(`${clientUrl}/dashboard/bookings/${existingBooking._id}?payment=success`)
      : res.redirect(`${clientUrl}/dashboard?payment=failed`);
  }

  if (status === 'success') {
    if (payment.metadata?.purpose === 'wallet') {
      await creditWallet({ userId: payment.user, paymentId: payment._id, amount: Number(payment.amount), gateway: 'payu', gatewayOrderId: payment.gatewayOrderId, gatewayPaymentId: String(mihpayid || ''), description: 'Wallet top-up via PayU', processedBy: 'payu_callback', ip: req.ip, userAgent: req.get('user-agent') });
      return res.redirect(clientUrl + '/dashboard/wallet?payment=success');
    }
    const booking = await Booking.findByIdAndUpdate(
      payment.metadata?.bookingId,
      { paymentStatus: 'paid', payuTxnId: String(mihpayid) },
      { returnDocument: 'after' }
    );
    if (booking) {
      if (payment.metadata?.paymentStage !== 'final') {
        // Restore a hidden failed booking if PayU later confirms the payment.
        booking.deletedAt = null;
        booking.deletedBy = null;
        booking.deletionReason = '';
      }
      if (payment.metadata?.paymentStage === 'final') {
        booking.finalPaymentStatus = 'paid';
      } else {
        booking.advancePaymentStatus = 'paid';
        booking.paymentStatus = 'paid';
      }
      await notifyProviderOfPaidBooking(req, booking, payment);
      booking.timeline.push({ status: 'paid', note: 'Payment received via PayU callback' });
      await booking.save();
      await Notification.create({
        user: payment.user,
        title: 'Payment Successful',
        message: `₹${payment.amount} paid for booking ${booking.bookingId}`,
        type: 'payment',
      });
      const io = req.app.get('io');
      io?.to(`user:${payment.user}`).emit('notification', {
        title: 'Payment Successful',
        message: `Booking ${booking.bookingId} paid`,
      });
      return res.redirect(`${clientUrl}/dashboard/bookings/${booking._id}?payment=success`);
    }
  }

  return res.redirect(`${clientUrl}/dashboard?payment=failed`);
});

export const getConfig = catchAsync(async (req, res) => {
  res.json({
    success: true,
    payu: {
      enabled: isPayuConfigured(),
      env: process.env.PAYU_ENV || (process.env.PAYU_BASE_URL?.includes('secure.payu.in') && !process.env.PAYU_BASE_URL?.includes('test.payu.in') ? 'production' : 'sandbox'),
      key: process.env.PAYU_MERCHANT_KEY || process.env.PAYU_KEY || null,
    },
  });
});
