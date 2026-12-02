import Payment from '../models/Payment.js';
import Booking from '../models/Booking.js';
import Provider from '../models/Provider.js';
import Notification from '../models/Notification.js';
import { catchAsync } from '../utils/catchAsync.js';
import { AppError } from '../utils/AppError.js';
import {
  buildPayuPayload,
  verifyPayuResponseHash,
  isPayuConfigured,
} from '../services/paymentService.js';

// Create PayU order for a completed booking (post-service payment)
export const createOrder = catchAsync(async (req, res) => {
  const { bookingId } = req.body;
  if (!bookingId) throw new AppError('bookingId is required', 400);

  const booking = await Booking.findById(bookingId);
  if (!booking) throw new AppError('Booking not found', 404);
  if (String(booking.customer) !== String(req.user._id)) {
    throw new AppError('Not your booking', 403);
  }
  const balanceCheckout = booking.status === 'in_progress' && booking.partsApproved && booking.paymentMethod !== 'cod' && booking.balancePaymentStatus === 'pending' && Number(booking.balanceAmount) > 0;
  if (booking.paymentStatus === 'paid' && !balanceCheckout) {
    throw new AppError('No additional online payment is due for this booking', 400);
  }
  if (booking.status === 'cancelled') {
    throw new AppError('Booking is cancelled', 400);
  }

  const isBalance = balanceCheckout;
  const payAmount = isBalance ? Number(booking.balanceAmount || 0) : Number(booking.advanceAmount || booking.estimatedAmount || 0);
  if (isBalance && booking.paymentMethod === 'cod') throw new AppError('COD bookings settle the approved remaining bill in cash.', 400);
  if (isBalance && booking.balancePaymentStatus !== 'pending') throw new AppError('No online balance is due for this booking.', 400);
  if (!payAmount || payAmount < 1) throw new AppError('Invalid amount', 400);
  if (!isPayuConfigured()) {
    throw new AppError('PayU is not configured', 503);
  }

  const gatewayOrderId = `ORD-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  const payment = await Payment.create({
    booking: booking._id,
    user: req.user._id,
    amount: payAmount,
    gateway: 'payu',
    gatewayOrderId,
    status: 'created',
    invoiceNumber: `INV-${Date.now()}`,
    metadata: { purpose: isBalance ? 'booking_balance' : 'booking_advance', bookingId: String(booking._id) },
  });

  const payuPayload = buildPayuPayload({
    amount: payAmount,
    txnid: gatewayOrderId,
    productinfo: `Booking ${booking.bookingId} ${isBalance ? 'final balance' : 'advance'}`,
    firstname: req.user.name || 'Customer',
    email: req.user.email || '',
    phone: req.user.phone || '',
    purpose: 'booking',
    bookingId: String(booking._id),
    paymentId: String(payment._id),
  });

  // Save payment link on booking
  booking.payuPaymentLink = payuPayload.action || '';
  await booking.save();

  res.json({
    success: true,
    gateway: 'payu',
    paymentId: payment._id,
    bookingId: booking._id,
    payu: payuPayload,
  });
});

// Verify PayU payment (API endpoint after redirect)
export const verifyPayment = catchAsync(async (req, res) => {
  const valid = verifyPayuResponseHash(req.body);
  if (!valid) throw new AppError('Payment verification failed — invalid signature', 400);

  const { txnid, mihpayid, status } = req.body;
  const existingPayment = await Payment.findOne({ gatewayOrderId: String(txnid) });
  if (!existingPayment) throw new AppError('Payment record not found', 404);
  if (Number(req.body.amount) !== Number(existingPayment.amount).toFixed(2) && Number(req.body.amount) !== Number(existingPayment.amount)) throw new AppError('Gateway amount does not match payment order.', 400);
  if (existingPayment.status === 'paid') return res.json({ success: true, status: 'already_processed', payment: existingPayment });
  const payment = await Payment.findOneAndUpdate(
    { gatewayOrderId: String(txnid), status: { $ne: 'paid' } },
    { status: status === 'success' ? 'paid' : 'failed', gatewayPaymentId: String(mihpayid) },
    { new: true }
  );
  if (!payment) throw new AppError('Payment record not found', 404);
  if (status !== 'success') {
    return res.json({ success: false, status, payment });
  }

  const booking = await Booking.findById(payment.metadata?.bookingId);
  if (booking) {
    if (payment.metadata?.purpose === 'booking_balance') {
      if (Number(payment.amount) !== Number(booking.balanceAmount)) throw new AppError('Payment amount does not match the approved final bill.', 400);
      booking.balancePaymentStatus = 'paid';
      booking.balancePaymentId = payment._id;
    } else {
      booking.paymentStatus = 'paid';
    }
    booking.payuTxnId = String(mihpayid);
    await booking.save();
  }
  if (!booking) throw new AppError('Booking not found', 404);

  booking.timeline.push({ status: payment.metadata?.purpose === 'booking_balance' ? 'balance_paid' : 'paid', note: payment.metadata?.purpose === 'booking_balance' ? 'Final service balance paid via PayU' : 'Travel and labour advance paid via PayU' });
  await booking.save();

  if (booking.status === 'pending') {
    const provider = await Provider.findById(booking.provider);
    if (provider) {
      const io = req.app.get('io');
      io?.to(`user:${provider.user}`).emit('booking:new', { bookingId: booking._id });
      await Notification.create({ user: provider.user, title: 'New Paid Booking Request', message: `New booking ${booking.bookingId} for ${booking.category}`, type: 'booking' });
    }
  }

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
    { status: status === 'success' ? 'paid' : 'failed', gatewayPaymentId: String(mihpayid) },
    { new: true }
  );
  if (!payment) {
    return res.redirect(`${clientUrl}/dashboard?payment=failed`);
  }
  if (Number(payload.amount) !== Number(payment.amount)) return res.redirect(`${clientUrl}/dashboard?payment=failed`);
  if (payment.status === 'paid') return res.redirect(`${clientUrl}/dashboard?payment=success`);
  payment.status = status === 'success' ? 'paid' : 'failed';
  payment.gatewayPaymentId = String(mihpayid || '');
  await payment.save();

  if (status === 'success') {
    const booking = await Booking.findById(payment.metadata?.bookingId);
    if (booking) {
      if (payment.metadata?.purpose === 'booking_balance') {
        if (Number(payment.amount) !== Number(booking.balanceAmount)) return res.redirect(`${clientUrl}/dashboard?payment=failed`);
        booking.balancePaymentStatus = 'paid';
        booking.balancePaymentId = payment._id;
      } else {
        booking.paymentStatus = 'paid';
      }
      booking.payuTxnId = String(mihpayid);
      await booking.save();
    }
    if (booking) {
      if (booking.status === 'pending') {
        const provider = await Provider.findById(booking.provider);
        if (provider) {
          const io = req.app.get('io');
          io?.to(`user:${provider.user}`).emit('booking:new', { bookingId: booking._id });
          await Notification.create({ user: provider.user, title: 'New Paid Booking Request', message: `New booking ${booking.bookingId} for ${booking.category}`, type: 'booking' });
        }
      }
      booking.timeline.push({ status: payment.metadata?.purpose === 'booking_balance' ? 'balance_paid' : 'paid', note: payment.metadata?.purpose === 'booking_balance' ? 'Final service balance paid via PayU callback' : 'Travel and labour advance paid via PayU callback' });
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
      env: process.env.PAYU_ENV || 'sandbox',
    },
  });
});
