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
  if (booking.paymentStatus === 'paid') {
    throw new AppError('Payment already done for this booking', 400);
  }
  if (booking.status === 'cancelled') {
    throw new AppError('Booking is cancelled', 400);
  }

  const payAmount = booking.finalAmount || booking.estimatedAmount || 0;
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
    metadata: { purpose: 'booking', bookingId: String(booking._id) },
  });

  const payuPayload = buildPayuPayload({
    amount: payAmount,
    txnid: gatewayOrderId,
    productinfo: `Booking ${booking.bookingId}`,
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
  const payment = await Payment.findOneAndUpdate(
    { gatewayOrderId: String(txnid) },
    { status: status === 'success' ? 'paid' : 'failed', gatewayPaymentId: String(mihpayid) },
    { new: true }
  );
  if (!payment) throw new AppError('Payment record not found', 404);
  if (status !== 'success') {
    return res.json({ success: false, status, payment });
  }

  const booking = await Booking.findByIdAndUpdate(
    payment.metadata?.bookingId,
    { paymentStatus: 'paid', payuTxnId: String(mihpayid) },
    { new: true }
  );
  if (!booking) throw new AppError('Booking not found', 404);

  booking.timeline.push({ status: 'paid', note: 'Payment received via PayU' });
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
  if (!payment) {
    return res.redirect(`${clientUrl}/dashboard?payment=failed`);
  }

  // A valid PayU hash is necessary but also bind the callback to the exact stored amount.
  if (Number(payload.amount).toFixed(2) !== Number(payment.amount).toFixed(2)) {
    return res.redirect(`${clientUrl}/dashboard?payment=failed`);
  }

  // PayU may retry callbacks. Do not duplicate booking notifications or timeline events.
  if (payment.status === 'paid') {
    const existingBooking = await Booking.findById(payment.metadata?.bookingId);
    return existingBooking
      ? res.redirect(`${clientUrl}/dashboard/bookings/${existingBooking._id}?payment=success`)
      : res.redirect(`${clientUrl}/dashboard?payment=failed`);
  }

  if (status !== 'success') {
    payment.status = 'failed';
    payment.gatewayPaymentId = String(mihpayid || '');
    await payment.save();
    return res.redirect(`${clientUrl}/dashboard?payment=failed`);
  }

  const claimedPayment = await Payment.findOneAndUpdate(
    { _id: payment._id, status: { $ne: 'paid' } },
    { $set: { status: 'paid', gatewayPaymentId: String(mihpayid || '') } },
    { new: true }
  );

  // Another concurrent callback may have completed this transaction first.
  if (!claimedPayment) {
    const latestPayment = await Payment.findById(payment._id);
    const existingBooking = await Booking.findById(payment.metadata?.bookingId);
    return latestPayment?.status === 'paid' && existingBooking
      ? res.redirect(`${clientUrl}/dashboard/bookings/${existingBooking._id}?payment=success`)
      : res.redirect(`${clientUrl}/dashboard?payment=failed`);
  }

  if (status === 'success') {
    const booking = await Booking.findByIdAndUpdate(
      payment.metadata?.bookingId,
      { paymentStatus: 'paid', payuTxnId: String(mihpayid) },
      { new: true }
    );
    if (booking) {
      if (booking.status === 'pending') {
        const provider = await Provider.findById(booking.provider);
        if (provider) {
          const io = req.app.get('io');
          io?.to(`user:${provider.user}`).emit('booking:new', { bookingId: booking._id });
          await Notification.create({ user: provider.user, title: 'New Paid Booking Request', message: `New booking ${booking.bookingId} for ${booking.category}`, type: 'booking' });
        }
      }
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
      env: process.env.PAYU_ENV || 'sandbox',
    },
  });
});
