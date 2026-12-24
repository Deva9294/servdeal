import mongoose from 'mongoose';
import Booking from '../models/Booking.js';
import Service from '../models/Service.js';
import Provider from '../models/Provider.js';
import Payment from '../models/Payment.js';
import Refund from '../models/Refund.js';
import Notification from '../models/Notification.js';
import { catchAsync } from '../utils/catchAsync.js';
import { AppError } from '../utils/AppError.js';
import { buildPayuPayload, isPayuConfigured } from '../services/paymentService.js';
import { cloudinary } from '../config/cloudinary.js';
import { buildProviderPriceQuote, getEligibleProvider, resolveActiveService } from '../services/providerMatchingService.js';
import Wallet from '../models/Wallet.js';
import User from '../models/User.js';
import WalletTransaction from '../models/WalletTransaction.js';
import { debitWalletForBooking, refundWalletForBooking } from './walletController.js';
import { calculateWalletPaymentSplit, getActualBookingAdvanceCollected } from '../services/walletPaymentService.js';
import { generateBookingStartOTP, verifyBookingStartOTP, generateBookingCompleteOTP, verifyBookingCompleteOTP } from '../services/otpService.js';
import { sendSmsOtp } from '../services/smsService.js';
import BookingOTP from '../models/BookingOTP.js';

const distanceKm = (a, b) => {
  const toRad = (v) => (v * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
};

const pushTimeline = (booking, status, note) => {
  booking.timeline.push({ status, note });
};

const createPayuOrderForBooking = async (booking, user, amount) => {
  const payAmount = Math.round(Number(amount ?? booking.advanceAmount ?? booking.estimatedAmount ?? 0) * 100) / 100;
  if (!payAmount || payAmount < 1) throw new AppError('Invalid booking amount', 400);
  if (!isPayuConfigured()) throw new AppError('PayU is not configured', 503);

  const gatewayOrderId = `SD${Date.now()}${Math.random().toString(36).slice(2, 10).toUpperCase()}`;
  const payment = await Payment.create({
    booking: booking._id,
    user: user._id,
    amount: payAmount,
    gateway: 'payu',
    gatewayOrderId,
    status: 'created',
    invoiceNumber: `INV-${Date.now()}`,
    metadata: { purpose: 'booking', paymentStage: 'advance', bookingId: String(booking._id) },
  });

  const payu = buildPayuPayload({
    amount: payAmount,
    txnid: gatewayOrderId,
    productinfo: `Booking ${booking.bookingId}`,
    firstname: user.name || 'Customer',
    email: user.email || '',
    phone: user.phone || '',
    purpose: 'booking',
    bookingId: String(booking._id),
    paymentId: String(payment._id),
  });

  booking.payuPaymentLink = payu.action || '';
  await booking.save();

  return { payment, payu };
};

export const createBooking = catchAsync(async (req, res) => {
  const { serviceId, providerId, scheduledAt, timeSlot, time, address, customerNotes, paymentMethod = 'payu' } = req.body;
  if (!providerId) throw new AppError('Select a nearby available provider.', 400);
  if (!scheduledAt || !Number.isFinite(new Date(scheduledAt).getTime()) || new Date(scheduledAt).getTime() <= Date.now()) throw new AppError('A future date and time are required.', 400);
  if (!address?.line1 || address.lat == null || address.lng == null) throw new AppError('Service address and live location are required.', 400);
  const customerLat = Number(address.lat), customerLng = Number(address.lng);
  if (!Number.isFinite(customerLat) || !Number.isFinite(customerLng) || customerLat < -90 || customerLat > 90 || customerLng < -180 || customerLng > 180) throw new AppError('Invalid customer coordinates.', 400);
  if (!['payu', 'cod'].includes(paymentMethod)) throw new AppError('Choose Full Online or COD for parts.', 400);

  const service = await resolveActiveService(serviceId);
  const slot = timeSlot || time || '';
  const { provider, distance: km } = await getEligibleProvider({
    providerId,
    service,
    customerLat,
    customerLng,
    scheduledAt,
    timeSlot: slot,
  });
  const [providerLng, providerLat] = provider.currentLocation.coordinates;

  const { pricingQuote } = buildProviderPriceQuote(provider, service, km);
  const { travelCharge, serviceFee, labourCharge } = pricingQuote;
  const partsEstimate = serviceFee;
  const advanceAmount = Math.round((travelCharge + labourCharge + (paymentMethod === 'payu' ? partsEstimate : 0)) * 100) / 100;
  if (advanceAmount < 1) throw new AppError('Provider pricing is incomplete. Ask the provider to set travel and labour charges.', 400);

  const scheduleDate = new Date(scheduledAt);

  // Apply the customer's wallet first, then collect only the remaining advance online.
  // For COD bookings, the advance is travel + labour; parts remain payable after work.
  const [wallet, customer, walletLedgerCount] = await Promise.all([
    Wallet.findOne({ user: req.user._id }).select('balance').lean(),
    User.findById(req.user._id).select('walletBalance').lean(),
    WalletTransaction.countDocuments({
      user: req.user._id,
      status: 'success',
      type: { $in: ['credit', 'debit', 'refund'] },
    }),
  ]);
  const walletBalance = Math.max(0, Number(wallet?.balance || 0));
  const legacyBalance = Math.max(0, Number(customer?.walletBalance || 0));
  // Legacy builds sometimes stored wallet credits only on User.walletBalance.
  // Use that balance for the split calculation only when no wallet ledger exists;
  // the debit helper reconciles the Wallet document before applying the debit.
  const availableWallet = walletLedgerCount === 0
    ? Math.max(walletBalance, legacyBalance)
    : walletBalance;
  const { walletPaidAmount, onlinePaidAmount } = calculateWalletPaymentSplit(advanceAmount, availableWallet);
  if (onlinePaidAmount > 0 && !isPayuConfigured()) {
    throw new AppError('Online payment is not configured. Please contact support or add sufficient wallet balance.', 503);
  }

  const booking = await Booking.create({
    customer: req.user._id, service: service._id, category: service.name, provider: provider._id,
    scheduledAt: scheduleDate, timeSlot: slot, address, customerNotes: customerNotes || '',
    estimatedAmount: travelCharge + labourCharge + partsEstimate,
    travelDistanceKm: Math.round(km * 100) / 100, travelRatePerKm: Number(provider.travelRatePerKm || 0),
    travelCharge, labourCharge, estimatedPartsAmount: partsEstimate, advanceAmount,
    walletPaidAmount, onlinePaidAmount,
    pricingBreakdown: {
      serviceFee, travel: travelCharge, labour: labourCharge, estimatedParts: partsEstimate,
      partsPaymentMode: paymentMethod === 'cod' ? 'cash_after_work' : 'online',
      walletPaid: walletPaidAmount, onlineDue: onlinePaidAmount,
    },
    paymentMethod, status: 'pending',
    paymentStatus: onlinePaidAmount === 0 ? 'paid' : 'pending',
    advancePaymentStatus: onlinePaidAmount === 0 ? 'paid' : 'pending',
    finalPaymentStatus: 'pending',
    timeline: [{ status: 'pending', note: onlinePaidAmount === 0
      ? 'Booking advance fully covered by wallet'
      : 'Wallet applied; awaiting remaining online advance payment' }],
  });

  let walletDebit;
  try {
    if (walletPaidAmount > 0) {
      walletDebit = await debitWalletForBooking({
        userId: req.user._id, bookingId: booking._id, amount: walletPaidAmount,
      });
    }
    if (onlinePaidAmount > 0) {
      const { payment, payu } = await createPayuOrderForBooking(booking, req.user, onlinePaidAmount);
      return res.status(201).json({
        success: true, data: booking, requiresPayment: true, paymentId: payment._id,
        advanceAmount, walletPaidAmount, onlinePaidAmount,
        walletBalance: walletDebit?.balance ?? Math.max(0, availableWallet - walletPaidAmount),
        pricing: booking.pricingBreakdown, payu,
      });
    }

    // Wallet covered the full advance: the provider can see the booking immediately.
    await Notification.create({
      user: provider.user, title: 'New Paid Booking Request',
      message: `New booking ${booking.bookingId} for ${booking.category}`, type: 'booking',
    });
    const io = req.app.get('io');
    io?.to(`user:${provider.user}`).emit('booking:new', { bookingId: booking._id });
    return res.status(201).json({
      success: true, data: booking, requiresPayment: false,
      advanceAmount, walletPaidAmount, onlinePaidAmount: 0,
      walletBalance: walletDebit?.balance ?? Math.max(0, availableWallet - walletPaidAmount),
      pricing: booking.pricingBreakdown,
    });
  } catch (error) {
    if (walletPaidAmount > 0 && walletDebit?.debited) {
      await refundWalletForBooking({
        userId: req.user._id, bookingId: booking._id, amount: walletPaidAmount,
        reason: `Refund for unsuccessful booking setup ${booking.bookingId}`,
      });
    }
    booking.status = 'cancelled';
    booking.paymentStatus = 'failed';
    booking.advancePaymentStatus = 'failed';
    await booking.save();
    throw error;
  }
});



export const cancelMyBooking = catchAsync(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw new AppError('Invalid booking ID.', 400);
  const session = await mongoose.startSession();
  let outcome;
  try {
    await session.withTransaction(async () => {
      const booking = await Booking.findOne({ _id: req.params.id, customer: req.user._id }).session(session);
      if (!booking) throw new AppError('Booking not found.', 404);
      if (booking.status === 'cancelled') {
        const existingRefund = await Refund.findOne({ booking: booking._id, user: req.user._id, status: { $in: ['pending', 'approved', 'processing', 'completed'] } }).session(session);
        outcome = { booking, refund: existingRefund, alreadyCancelled: true };
        return;
      }
      if (!['pending', 'upcoming'].includes(booking.status)) {
        throw new AppError('Self-service cancellation is available only before the provider starts travelling. Contact support for an active journey or service.', 409);
      }
      const paymentInFlight = await Payment.exists({ booking: booking._id, status: 'created' }).session(session);
      if (paymentInFlight || booking.paymentStatus === 'pending' || booking.advancePaymentStatus === 'pending') {
        throw new AppError('Payment is still awaiting gateway confirmation. Please wait for the payment result before cancelling.', 409);
      }

      const advanceCollected = getActualBookingAdvanceCollected(booking);
      const total = Math.max(0, Math.round(Number(booking.finalAmount ?? booking.estimatedAmount ?? 0) * 100) / 100);
      const finalCollected = booking.finalPaymentStatus === 'paid'
        ? Math.round(Math.max(0, total - advanceCollected) * 100) / 100 : 0;
      const collected = Math.round((advanceCollected + finalCollected) * 100) / 100;
      const refundable = Math.round(Math.max(0, collected - Number(booking.refundedAmount || 0) - Number(booking.refundReservedAmount || 0)) * 100) / 100;

      let refund = null;
      if (refundable > 0) {
        const activeRefund = await Refund.findOne({
          booking: booking._id, user: req.user._id,
          status: { $in: ['pending', 'approved', 'processing'] },
        }).session(session);
        if (activeRefund) throw new AppError('A refund is already being processed for this booking.', 409);
        const [createdRefund] = await Refund.create([{
          user: req.user._id,
          booking: booking._id,
          payment: booking.payment,
          amount: refundable,
          reason: String(req.body?.reason || 'Customer cancelled before service started').slice(0, 1000),
          status: 'pending',
          refundMethod: 'wallet',
          metadata: { source: 'customer_cancellation', collectedAmount: collected },
        }], { session });
        refund = createdRefund;
        booking.refundReservedAmount = Math.round((Number(booking.refundReservedAmount || 0) + refundable) * 100) / 100;
      }

      booking.status = 'cancelled';
      booking.providerLocation = null;
      booking.etaMinutes = null;
      booking.timeline.push({
        status: 'cancelled',
        note: refund ? 'Customer cancelled before service started; collected amount reserved for admin refund review.' : 'Customer cancelled before service started; no collected payment was due for refund.',
      });
      await booking.save({ session });
      outcome = { booking, refund, alreadyCancelled: false };
    });
  } finally {
    await session.endSession();
  }

  const io = req.app.get('io');
  io?.to(`booking:${req.params.id}`).emit('booking:cancelled', { bookingId: req.params.id, status: 'cancelled' });
  res.json({
    success: true,
    data: outcome.booking,
    refund: outcome.refund ? { id: outcome.refund._id, amount: outcome.refund.amount, status: outcome.refund.status } : null,
    message: outcome.alreadyCancelled ? 'Booking was already cancelled.' : 'Booking cancelled successfully.',
  });
});

export const deleteMyFailedBooking = catchAsync(async (req, res) => {
  // Only the owning customer can hide an unpaid/failed booking from their history.
  // Never physically delete a booking or its Payment/WalletTransaction audit trail.
  const booking = await Booking.findOne({ _id: req.params.id, customer: req.user._id });
  if (!booking) throw new AppError('Booking not found', 404);
  if (booking.deletedAt) return res.json({ success: true, message: 'Booking already removed from your history.' });

  if (!['pending', 'cancelled'].includes(booking.status)) {
    throw new AppError('Only failed or incomplete bookings can be removed. Active and completed bookings cannot be deleted.', 409);
  }

  const activeOrSuccessfulPayment = await Payment.exists({
    booking: booking._id,
    status: { $in: ['created', 'paid'] },
  });
  if (activeOrSuccessfulPayment || booking.paymentStatus === 'paid' || booking.advancePaymentStatus === 'paid') {
    throw new AppError('Payment is pending or successful. Please wait for payment verification or use the cancellation/refund process.', 409);
  }

  if (Number(booking.walletPaidAmount || 0) > 0 && booking.paymentStatus !== 'failed') {
    throw new AppError('Wallet amount must be refunded before this booking can be removed.', 409);
  }

  if (booking.paymentStatus !== 'failed') {
    throw new AppError('Only a booking with a confirmed failed payment can be removed. Please wait for payment verification.', 409);
  }

  booking.deletedAt = new Date();
  booking.deletedBy = req.user._id;
  booking.deletionReason = 'Customer removed failed/incomplete booking from history';
  booking.timeline.push({ status: 'hidden', note: 'Customer removed this failed booking from booking history; financial records retained.' });
  await booking.save();

  // Close the race where PayU confirms the payment between the initial payment
  // check and this save. The callback also restores hidden bookings on success.
  const lateSuccessfulPayment = await Payment.exists({ booking: booking._id, status: 'paid' });
  if (lateSuccessfulPayment) {
    booking.deletedAt = null;
    booking.deletedBy = null;
    booking.deletionReason = '';
    booking.timeline.push({ status: 'paid', note: 'Booking restored because payment was confirmed during history removal.' });
    await booking.save();
    throw new AppError('Payment was confirmed while removing this booking. The booking has been restored to your history.', 409);
  }

  res.json({ success: true, message: 'Failed booking removed from your history.' });
});

export const getMyBookings = catchAsync(async (req, res) => {
  const filter = { customer: req.user._id, deletedAt: null };
  if (req.query.status && req.query.status !== 'all') {
    const statusGroups = { upcoming: ['pending', 'upcoming'], ongoing: ['on_the_way', 'arrived', 'in_progress'], completed: ['completed', 'paid'] };
    filter.status = statusGroups[req.query.status] ? { $in: statusGroups[req.query.status] } : req.query.status;
  }

  const bookings = await Booking.find(filter)
    .populate('service', 'name slug icon')
    .populate({ path: 'provider', select: 'fullName shopName profilePicture phone' })
    .sort('-createdAt');
  res.json({ success: true, data: bookings });
});

export const getBooking = catchAsync(async (req, res) => {
  const booking = await Booking.findById(req.params.id)
    .populate('service')
    .populate({ path: 'provider', select: 'fullName shopName profilePicture phone currentLocation' })
    .populate('customer', 'name phone');
  if (!booking) throw new AppError('Booking not found', 404);

  const isCustomer = String(booking.customer._id || booking.customer) === String(req.user._id);
  const provider = await Provider.findOne({ user: req.user._id });
  const isProvider = provider && String(booking.provider?._id || booking.provider) === String(provider._id);
  const isAdmin = ['admin', 'superadmin'].includes(req.user.role);

  if (!isCustomer && !isProvider && !isAdmin) {
    throw new AppError('Not authorized', 403);
  }

  res.json({ success: true, data: booking });
});

export const getBookingTracking = catchAsync(async (req, res) => {
  const booking = await Booking.findById(req.params.id)
    .populate({ path: 'provider', select: 'fullName shopName profilePicture phone' });
  if (!booking) throw new AppError('Booking not found', 404);

  const isCustomer = String(booking.customer) === String(req.user._id);
  if (!isCustomer && !['admin', 'superadmin'].includes(req.user.role)) {
    throw new AppError('Not authorized', 403);
  }

  if (!['upcoming', 'on_the_way', 'arrived', 'in_progress'].includes(booking.status)) {
    throw new AppError('Tracking is unavailable for this booking status.', 400);
  }

  // A moving provider pin is customer-visible only while the provider is travelling.
  const isEnRoute = booking.status === 'on_the_way';
  const locationUpdatedAt = isEnRoute && booking.providerLocation?.updatedAt
    ? new Date(booking.providerLocation.updatedAt) : null;
  const locationAgeMs = locationUpdatedAt ? Date.now() - locationUpdatedAt.getTime() : null;
  const locationFresh = locationAgeMs != null && locationAgeMs >= 0 && locationAgeMs <= 90_000;

  res.json({
    success: true,
    data: {
      bookingId: booking.bookingId,
      status: booking.status,
      providerLocation: isEnRoute && locationFresh ? booking.providerLocation : null,
      locationFresh,
      locationAgeSeconds: locationAgeMs == null ? null : Math.max(0, Math.floor(locationAgeMs / 1000)),
      address: booking.address,
      provider: booking.provider,
      etaMinutes: locationFresh ? booking.etaMinutes : null,
    },
  });
});

export const getProviderBookings = catchAsync(async (req, res) => {
  const provider = await Provider.findOne({ user: req.user._id });
  if (!provider) throw new AppError('Provider profile not found', 404);

  // Unpaid booking drafts must never be visible to providers.
  const filter = { provider: provider._id, paymentStatus: 'paid', status: { $ne: 'cancelled' } };
  if (req.query.status) filter.status = req.query.status;

  const bookings = await Booking.find(filter)
    .populate('service', 'name slug icon')
    .populate('customer', 'name phone avatar')
    .sort('-scheduledAt');

  res.json({ success: true, data: bookings });
});

export const acceptBooking = catchAsync(async (req, res) => {
  const provider = await Provider.findOne({ user: req.user._id });
  if (!provider) throw new AppError('Provider not found', 404);

  if (provider.verificationStatus !== 'verified' || !provider.isOnline) {
    throw new AppError('Your verified provider account must be online to accept a booking.', 403);
  }
  const booking = await Booking.findOneAndUpdate(
    { _id: req.params.id, provider: provider._id, status: 'pending', paymentStatus: 'paid' },
    { $set: { status: 'upcoming' }, $push: { timeline: { status: 'upcoming', note: 'Provider accepted the booking' } } },
    { returnDocument: 'after' }
  );
  if (!booking) throw new AppError('Booking is no longer available or its advance payment is not confirmed.', 409);
  const [providerLng, providerLat] = provider.currentLocation?.coordinates || [];
  if (Number.isFinite(providerLat) && Number.isFinite(providerLng)) {
    booking.providerLocation = { lat: providerLat, lng: providerLng, updatedAt: provider.locationUpdatedAt || new Date() };
    const customerLat = Number(booking.address?.lat), customerLng = Number(booking.address?.lng);
    if (Number.isFinite(customerLat) && Number.isFinite(customerLng)) booking.etaMinutes = Math.max(1, Math.ceil((distanceKm({ lat: providerLat, lng: providerLng }, { lat: customerLat, lng: customerLng }) / 25) * 60));
  }
  await booking.save();

  const io = req.app.get('io');
  const acceptedPayload = { bookingId: booking._id, status: 'upcoming' };
  io?.to(`user:${booking.customer}`).emit('booking:accepted', acceptedPayload);
  io?.to(`booking:${booking._id}`).emit('booking:accepted', acceptedPayload);
  await Notification.create({
    user: booking.customer,
    title: 'Booking Accepted',
    message: `Your booking ${booking.bookingId} has been accepted.`,
    type: 'booking',
  });

  res.json({ success: true, data: booking });
});

export const rejectBooking = catchAsync(async (req, res) => {
  const provider = await Provider.findOne({ user: req.user._id });
  if (!provider) throw new AppError('Provider not found', 404);

  const existingBooking = await Booking.findOne({
    _id: req.params.id, provider: provider._id, status: 'pending', paymentStatus: 'paid',
  });
  if (!existingBooking) throw new AppError('Booking is no longer available or its advance payment is not confirmed.', 409);

  // Refund only the amount confirmed as collected. New bookings store the exact
  // wallet + PayU split; advanceAmount is a legacy fallback for paid records.
  const recordedCollection = Math.round((
    Number(existingBooking.walletPaidAmount || 0) + Number(existingBooking.onlinePaidAmount || 0)
  ) * 100) / 100;
  const refundAmount = recordedCollection > 0
    ? recordedCollection
    : Math.round(Number(existingBooking.advanceAmount || 0) * 100) / 100;
  if (!Number.isFinite(refundAmount) || refundAmount <= 0) {
    throw new AppError('Confirmed collection amount is missing; booking was not cancelled. Please reconcile the payment first.', 409);
  }

  // Credit first with a stable idempotency key, then transition the booking.
  // If the status update is retried, the refund ledger prevents a second credit.
  await refundWalletForBooking({
    userId: existingBooking.customer, bookingId: existingBooking._id, amount: refundAmount,
    reason: `Wallet refund for provider-declined booking ${existingBooking.bookingId}`,
  });

  const booking = await Booking.findOneAndUpdate(
    { _id: existingBooking._id, provider: provider._id, status: 'pending', paymentStatus: 'paid' },
    {
      $set: { status: 'cancelled', paymentStatus: 'refunded', advancePaymentStatus: 'refunded' },
      $push: { timeline: { status: 'cancelled', note: 'Provider declined the booking; confirmed payment returned to wallet' } },
    },
    { returnDocument: 'after' }
  );
  if (!booking) throw new AppError('Refund was safely recorded, but the booking status changed. Please refresh the booking.', 409);

  provider.cancelledJobs = Number(provider.cancelledJobs || 0) + 1;
  await provider.save();
  await Notification.create({
    user: booking.customer,
    title: 'Booking Declined',
    message: `Your booking ${booking.bookingId} was declined by the provider. ₹${refundAmount.toFixed(2)} has been returned to your ServDeal wallet. Please choose another available provider or contact support.`,
    type: 'booking',
  });

  const io = req.app.get('io');
  const rejectedPayload = { bookingId: booking._id, status: 'cancelled', refundAmount };
  io?.to(`user:${booking.customer}`).emit('booking:rejected', rejectedPayload);
  io?.to(`booking:${booking._id}`).emit('booking:rejected', rejectedPayload);

  res.json({ success: true, data: booking, refund: { amount: refundAmount, destination: 'wallet' } });
});
export const startJob = catchAsync(async (req, res) => {
  const provider = await Provider.findOne({ user: req.user._id });
  if (!provider) throw new AppError('Provider not found', 404);

  const booking = await Booking.findOne({ _id: req.params.id, provider: provider._id });
  if (!booking) throw new AppError('Booking not found', 404);
  if (booking.status !== 'upcoming') throw new AppError('Booking not ready to start', 400);

  const { lat, lng } = req.body;
  booking.status = 'on_the_way';
  if (lat != null && lng != null) {
    booking.providerLocation = { lat, lng, updatedAt: new Date() };
  }
  pushTimeline(booking, 'on_the_way', 'Provider is on the way to your location');
  await booking.save();

  const io = req.app.get('io');
  const startedPayload = { bookingId: booking._id, status: 'on_the_way' };
  io?.to(`user:${booking.customer}`).emit('booking:started', startedPayload);
  io?.to(`booking:${booking._id}`).emit('booking:started', startedPayload);

  res.json({ success: true, data: booking });
});

export const markArrived = catchAsync(async (req, res) => {
  const provider = await Provider.findOne({ user: req.user._id });
  if (!provider) throw new AppError('Provider not found', 404);
  const booking = await Booking.findOne({ _id: req.params.id, provider: provider._id, status: 'on_the_way' });
  if (!booking) throw new AppError('Booking not found or provider is not en route', 404);
  booking.status = 'arrived';
  booking.providerLocation = null;
  booking.etaMinutes = 0;
  pushTimeline(booking, 'arrived', 'Provider has arrived at the service location');
  await booking.save();
  const anotherJourney = await Booking.exists({ provider: provider._id, _id: { $ne: booking._id }, status: 'on_the_way' });
  if (!anotherJourney) {
    provider.liveLocation = undefined;
    await provider.save();
  }
  const io = req.app.get('io');
  const payload = { bookingId: booking._id, status: 'arrived' };
  io?.to(`user:${booking.customer}`).emit('booking:arrived', payload);
  io?.to(`booking:${booking._id}`).emit('booking:arrived', payload);
  res.json({ success: true, data: booking });
});

export const sendBookingStartOTP = catchAsync(async (req, res) => {
  const booking = await Booking.findOne({
    _id: req.params.id,
    customer: req.user._id,
    status: 'arrived',
  });
  if (!booking) throw new AppError('OTP can be requested only for your booking after the provider arrives.', 404);

  const customer = await User.findById(req.user._id).select('phone');
  if (!customer?.phone) throw new AppError('A verified mobile number is required for start verification.', 400);

  const otp = await generateBookingStartOTP(booking._id);
  try {
    await sendSmsOtp(customer.phone, otp);
  } catch (error) {
    await BookingOTP.deleteOne({ booking: booking._id });
    console.error('[Booking start OTP]', error.message);
    throw new AppError('Could not send the service-start OTP. Please try again later.', 503);
  }

  res.json({ success: true, message: 'Service-start OTP sent to your registered mobile number.' });
});

export const startWork = catchAsync(async (req, res) => {
  const provider = await Provider.findOne({ user: req.user._id });
  if (!provider) throw new AppError('Provider not found', 404);
  const booking = await Booking.findOne({ _id: req.params.id, provider: provider._id, status: 'arrived' });
  if (!booking) throw new AppError('Provider must mark arrival before starting work', 400);
  const otpVerified = await verifyBookingStartOTP(booking._id, String(req.body.otp || ''));
  if (!otpVerified) throw new AppError('Enter the valid customer OTP to start this service.', 400);
  booking.otpVerifiedStart = true;
  booking.status = 'in_progress';
  pushTimeline(booking, 'in_progress', 'Customer OTP verified; service work started');
  await booking.save();
  const io = req.app.get('io');
  const payload = { bookingId: booking._id, status: 'in_progress' };
  io?.to(`user:${booking.customer}`).emit('booking:work_started', payload);
  io?.to(`booking:${booking._id}`).emit('booking:work_started', payload);
  res.json({ success: true, data: booking });
});

export const updateJobLocation = catchAsync(async (req, res) => {
  const lat = Number(req.body.lat);
  const lng = Number(req.body.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) throw new AppError('Valid GPS latitude and longitude are required.', 400);

  const provider = await Provider.findOne({ user: req.user._id });
  if (!provider) throw new AppError('Provider not found', 404);

  const booking = await Booking.findOne({ _id: req.params.id, provider: provider._id, status: 'on_the_way' });
  if (!booking) throw new AppError('Active booking not found', 404);

  const customerLat = Number(booking.address?.lat);
  const customerLng = Number(booking.address?.lng);
  const remainingKm = Number.isFinite(customerLat) && Number.isFinite(customerLng)
    ? distanceKm({ lat, lng }, { lat: customerLat, lng: customerLng }) : null;
  const updatedAt = new Date();
  booking.providerLocation = { lat, lng, updatedAt };
  if (remainingKm != null) booking.etaMinutes = Math.max(1, Math.ceil((remainingKm / 25) * 60));
  // Keep the permanent shop pin untouched; store the provider's moving GPS separately.
  provider.liveLocation = { lat, lng, updatedAt };
  await provider.save();
  await booking.save();

  const io = req.app.get('io');
  const locationPayload = { bookingId: booking._id, lat, lng, etaMinutes: booking.etaMinutes, updatedAt: booking.providerLocation.updatedAt };
  io?.to(`user:${booking.customer}`).emit('booking:location', locationPayload);
  io?.to(`booking:${booking._id}`).emit('booking:location', locationPayload);

  res.json({ success: true, data: booking.providerLocation });
});

export const uploadWorkPhoto = catchAsync(async (req, res) => {
  if (!req.file) throw new AppError('Choose a JPG, PNG or WEBP photo (max 8 MB).', 400);
  if (!process.env.CLOUDINARY_CLOUD_NAME || !process.env.CLOUDINARY_API_KEY || !process.env.CLOUDINARY_API_SECRET) {
    throw new AppError('Work photo uploads are temporarily unavailable. Cloudinary is not configured.', 503);
  }
  const provider = await Provider.findOne({ user: req.user._id });
  if (!provider) throw new AppError('Provider not found', 404);
  const booking = await Booking.findOne({ _id: req.params.id, provider: provider._id, status: 'in_progress' });
  if (!booking) throw new AppError('Only the assigned provider can upload proof during active work.', 404);
  if ((booking.workPhotos || []).length >= 10) throw new AppError('Maximum 10 work photos allowed.', 400);

  const uploaded = await new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      { folder: 'servdeal/work-proof', resource_type: 'image', transformation: [{ width: 1600, height: 1600, crop: 'limit' }] },
      (error, result) => error ? reject(error) : resolve(result)
    );
    stream.end(req.file.buffer);
  });
  booking.workPhotos.push(uploaded.secure_url);
  await booking.save();
  res.status(201).json({ success: true, data: { url: uploaded.secure_url, workPhotos: booking.workPhotos } });
});

export const sendBookingCompletionOTP = catchAsync(async (req, res) => {
  const booking = await Booking.findOne({
    _id: req.params.id,
    customer: req.user._id,
    status: 'in_progress',
  });
  if (!booking) throw new AppError('Completion OTP can be requested only for your active booking.', 404);

  const customer = await User.findById(req.user._id).select('phone');
  if (!customer?.phone) throw new AppError('A verified mobile number is required for completion confirmation.', 400);

  const otp = await generateBookingCompleteOTP(booking._id);
  try {
    await sendSmsOtp(customer.phone, otp);
  } catch (error) {
    await BookingOTP.updateOne(
      { booking: booking._id },
      { $unset: { completeOTP: 1, completeOTPExpires: 1 }, $set: { completeOTPVerified: false } }
    );
    console.error('[Booking completion OTP]', error.message);
    throw new AppError('Could not send the completion OTP. Please try again later.', 503);
  }

  res.json({ success: true, message: 'Service-completion OTP sent to your registered mobile number.' });
});

export const completeJob = catchAsync(async (req, res) => {
  const provider = await Provider.findOne({ user: req.user._id });
  if (!provider) throw new AppError('Provider not found', 404);

  const booking = await Booking.findOne({ _id: req.params.id, provider: provider._id });
  if (!booking) throw new AppError('Booking not found', 404);
  if (booking.status !== 'in_progress') throw new AppError('Job not in progress', 400);

  const workPhotos = (booking.workPhotos || []).filter((url) => typeof url === 'string' && /^https:\/\//i.test(url)).slice(0, 10);
  if (!workPhotos.length) throw new AppError('Upload at least one work completion photo before completing the job.', 400);
  const otpVerified = await verifyBookingCompleteOTP(booking._id, String(req.body.otp || ''));
  if (!otpVerified) throw new AppError('Enter the valid customer completion OTP before closing this job.', 400);
  booking.otpVerifiedComplete = true;
  if (req.body.providerNotes) booking.providerNotes = String(req.body.providerNotes).slice(0, 1000);
  booking.status = 'completed';
  booking.finalAmount = booking.estimatedAmount;
  pushTimeline(booking, 'completed', 'Service completed successfully');
  await booking.save();

  provider.completedJobs += 1;
  await provider.save();

  const io = req.app.get('io');
  io?.to(`user:${booking.customer}`).emit('booking:completed', { bookingId: booking._id });
  io?.to(`booking:${booking._id}`).emit('booking:completed', { bookingId: booking._id });

  res.json({ success: true, data: booking });
});

export const confirmCashPayment = catchAsync(async (req, res) => {
  const provider = await Provider.findOne({ user: req.user._id });
  if (!provider) throw new AppError('Provider not found', 404);

  const booking = await Booking.findOne({
    _id: req.params.id,
    provider: provider._id,
    status: 'completed',
  });
  if (!booking) throw new AppError('Completed booking not found.', 404);
  if (booking.paymentMethod !== 'cod') {
    throw new AppError('Cash balance confirmation is available only for COD bookings.', 400);
  }
  if (booking.finalPaymentStatus === 'paid') {
    return res.json({ success: true, data: booking, message: 'Cash payment was already confirmed.' });
  }

  const total = Number(booking.finalAmount ?? booking.estimatedAmount ?? 0);
  const advance = getActualBookingAdvanceCollected(booking);
  const balance = Math.max(0, total - advance);
  if (balance < 1) throw new AppError('No cash balance is due for this booking.', 400);

  booking.finalPaymentStatus = 'paid';
  pushTimeline(booking, 'paid', `Cash balance of ₹${balance.toFixed(2)} received by provider`);
  await booking.save();

  const io = req.app.get('io');
  const payload = { bookingId: booking._id, finalPaymentStatus: 'paid', amount: balance };
  io?.to(`user:${booking.customer}`).emit('booking:payment_received', payload);
  io?.to(`booking:${booking._id}`).emit('booking:payment_received', payload);
  await Notification.create({
    user: booking.customer,
    title: 'Cash Payment Confirmed',
    message: `Your cash balance of ₹${balance.toFixed(2)} was confirmed for booking ${booking.bookingId}.`,
    type: 'payment',
  });

  res.json({ success: true, data: booking, message: 'Cash payment confirmed.' });
});

export const getAllBookings = catchAsync(async (req, res) => {
  const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 25));
  const search = String(req.query.search || '').trim().slice(0, 100);
  const status = String(req.query.status || '').trim();
  const filter = {};

  if (status && status !== 'all') filter.status = status;
  if (search) {
    const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, 'i');
    const [customers, services] = await Promise.all([
      User.find({ name: regex }).select('_id').limit(500).lean(),
      Service.find({ name: regex }).select('_id').limit(500).lean(),
    ]);
    filter.$or = [
      { bookingId: regex },
      { 'address.city': regex },
      { customer: { $in: customers.map((user) => user._id) } },
      { service: { $in: services.map((service) => service._id) } },
    ];
  }

  const [bookings, total] = await Promise.all([
    Booking.find(filter)
      .populate('service', 'name')
      .populate('customer', 'name')
      .populate({ path: 'provider', select: 'fullName shopName' })
      .sort('-createdAt')
      .skip((page - 1) * limit)
      .limit(limit),
    Booking.countDocuments(filter),
  ]);
  res.json({ success: true, data: bookings, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
});
