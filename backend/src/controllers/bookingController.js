import mongoose from 'mongoose';
import Booking from '../models/Booking.js';
import Service from '../models/Service.js';
import Provider from '../models/Provider.js';
import Payment from '../models/Payment.js';
import Notification from '../models/Notification.js';
import { catchAsync } from '../utils/catchAsync.js';
import { AppError } from '../utils/AppError.js';
import { buildPayuPayload, isPayuConfigured } from '../services/paymentService.js';
import { cloudinary } from '../config/cloudinary.js';
import { buildProviderPriceQuote, getEligibleProvider, resolveActiveService } from '../services/providerMatchingService.js';
import Wallet from '../models/Wallet.js';
import User from '../models/User.js';
import WalletTransaction from '../models/WalletTransaction.js';
import DealCoinTransaction from '../models/DealCoinTransaction.js';
import { debitWalletForBooking, refundWalletForBooking } from './walletController.js';
import { calculateWalletPaymentSplit } from '../services/walletPaymentService.js';
import { generateBookingStartOTP, verifyBookingStartOTP, generateBookingCompleteOTP, verifyBookingCompleteOTP } from '../services/otpService.js';
import { sendOtpEmail } from '../services/emailOtpService.js';
import BookingOTP from '../models/BookingOTP.js';
import { creditProviderEarningForBooking } from '../services/providerEarningsService.js';
import { awardFirstPaidBookingReferral } from './referralController.js';
import { awardDealCoinsForBooking } from '../services/dealCoinService.js';
import { redeemDealCoinsForBooking, refundRedeemedDealCoins } from '../services/dealCoinRedemptionService.js';
import { isBookingFullyPaidForReferral } from '../utils/referralEligibility.js';
import { hasAllowedImageSignature } from '../utils/imageSignature.js';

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

// All booking verification codes are delivered to the customer's registered email.
const maskEmail = (email) => {
  const [local = '', domain = ''] = String(email || '').split('@');
  if (!local || !domain) return '';
  const visible = local.length > 3 ? local.slice(0, 2) : local.slice(0, 1);
  return `${visible}${'*'.repeat(Math.max(2, local.length - visible.length))}@${domain}`;
};

const deliverBookingOtp = async ({ email, otp, purpose, label }) => {
  if (!email || String(email).endsWith('@servdeal.temp')) {
    return { sentVia: [], errorCode: 'VALID_EMAIL_REQUIRED' };
  }
  try {
    await sendOtpEmail(email, otp, purpose);
    return { sentVia: ['email'], sentTo: maskEmail(email) };
  } catch (error) {
    const errorCode = String(error?.code || 'EMAIL_DELIVERY_FAILED').slice(0, 40);
    console.error(`[${label}] Email OTP delivery failed (${errorCode}).`);
    return { sentVia: [], errorCode };
  }
};

const createPayuOrderForBooking = async (booking, user, amount, req) => {
  const payAmount = Math.round(Number(amount ?? booking.advanceAmount ?? booking.estimatedAmount ?? 0) * 100) / 100;
  if (!payAmount || payAmount < 1) throw new AppError('Invalid booking amount', 400);
  if (!isPayuConfigured()) throw new AppError('PayU is not configured', 503);

  const gatewayOrderId = `ORD-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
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
    clientIp: req.ip,
    deviceInfo: req.get('user-agent'),
  });

  booking.payuPaymentLink = payu.action || '';
  await booking.save();

  return { payment, payu };
};

export const createBooking = catchAsync(async (req, res) => {
  const { serviceId, providerId, scheduledAt, timeSlot, time, address, customerNotes, paymentMethod = 'payu', dealCoinsToRedeem = 0 } = req.body;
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
  const baseAdvanceAmount = Math.round((travelCharge + labourCharge + (paymentMethod === 'payu' ? partsEstimate : 0)) * 100) / 100;
  const baseEstimatedAmount = travelCharge + labourCharge + partsEstimate;
  if (baseAdvanceAmount < 1) throw new AppError('Provider pricing is incomplete. Ask the provider to set travel and labour charges.', 400);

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
  const booking = await Booking.create({
    customer: req.user._id, service: service._id, category: service.name, provider: provider._id,
    scheduledAt: scheduleDate, timeSlot: slot, address, customerNotes: customerNotes || '',
    estimatedAmount: baseEstimatedAmount,
    travelDistanceKm: Math.round(km * 100) / 100, travelRatePerKm: Number(provider.travelRatePerKm || 0),
    travelCharge, labourCharge, estimatedPartsAmount: partsEstimate, advanceAmount: baseAdvanceAmount,
    walletPaidAmount: 0, onlinePaidAmount: 0, dealCoinsRedeemed: 0, dealCoinDiscountAmount: 0,
    pricingBreakdown: {
      serviceFee, travel: travelCharge, labour: labourCharge, estimatedParts: partsEstimate,
      partsPaymentMode: paymentMethod === 'cod' ? 'cash_after_work' : 'online',
      walletPaid: 0, onlineDue: 0,
    },
    paymentMethod, status: 'pending',
    paymentStatus: 'pending',
    advancePaymentStatus: 'pending',
    finalPaymentStatus: 'pending',
    timeline: [{ status: 'pending', note: 'Booking created; payment calculation in progress' }],
  });

  let walletDebit;
  let coinRedemption = null;
  let advanceAmount = baseAdvanceAmount;
  let walletPaidAmount = 0;
  let onlinePaidAmount = 0;
  try {
    const requestedCoins = Math.floor(Number(dealCoinsToRedeem) || 0);
    if (requestedCoins > 0) {
      // For COD, redemption is applied to the upfront advance only; the
      // server caps it by both 20% of the full payable and the advance due.
      const redemptionBase = Math.min(baseEstimatedAmount, baseAdvanceAmount * 5);
      coinRedemption = await redeemDealCoinsForBooking({
        userId: req.user._id, bookingId: booking._id,
        payableAmount: redemptionBase, requestedCoins,
      });
      if (!coinRedemption.redeemed) {
        throw new AppError(coinRedemption.reason === 'insufficient_deal_coins'
          ? `Insufficient Deal Coins. Available: ${coinRedemption.availableCoins || 0}.`
          : 'Deal Coins redemption requires at least 1,000 coins and must stay within the 20% booking limit.', 400);
      }
      advanceAmount = Math.round((baseAdvanceAmount - coinRedemption.discountAmount) * 100) / 100;
      booking.estimatedAmount = Math.max(0, Math.round((baseEstimatedAmount - coinRedemption.discountAmount) * 100) / 100);
      booking.advanceAmount = advanceAmount;
      booking.dealCoinsRedeemed = coinRedemption.coins;
      booking.dealCoinDiscountAmount = coinRedemption.discountAmount;
      booking.pricingBreakdown = {
        ...(booking.pricingBreakdown || {}),
        dealCoinsRedeemed: coinRedemption.coins,
        dealCoinDiscount: coinRedemption.discountAmount,
      };
    }

    ({ walletPaidAmount, onlinePaidAmount } = calculateWalletPaymentSplit(advanceAmount, availableWallet));
    if (onlinePaidAmount > 0 && !isPayuConfigured()) {
      throw new AppError('Online payment is not configured. Please contact support or add sufficient wallet balance.', 503);
    }
    booking.walletPaidAmount = walletPaidAmount;
    booking.onlinePaidAmount = onlinePaidAmount;
    booking.paymentStatus = onlinePaidAmount === 0 ? 'paid' : 'pending';
    booking.advancePaymentStatus = onlinePaidAmount === 0 ? 'paid' : 'pending';
    booking.pricingBreakdown = {
      ...(booking.pricingBreakdown || {}),
      walletPaid: walletPaidAmount,
      onlineDue: onlinePaidAmount,
    };
    booking.timeline.push({ status: 'pending', note: onlinePaidAmount === 0
      ? 'Booking advance covered by wallet and eligible Deal Coins'
      : 'Deal Coins and wallet applied; awaiting remaining online advance payment' });
    await booking.save();

    if (walletPaidAmount > 0) {
      walletDebit = await debitWalletForBooking({
        userId: req.user._id, bookingId: booking._id, amount: walletPaidAmount,
      });
    }
    if (onlinePaidAmount > 0) {
      const { payu } = await createPayuOrderForBooking(booking, req.user, onlinePaidAmount, req);
      return res.status(201).json({
        success: true, data: booking, requiresPayment: true,
        advanceAmount, walletPaidAmount, onlinePaidAmount,
        dealCoinsRedeemed: coinRedemption?.coins || 0, dealCoinDiscountAmount: coinRedemption?.discountAmount || 0,
        walletBalance: walletDebit?.balance ?? Math.max(0, availableWallet - walletPaidAmount),
        pricing: booking.pricingBreakdown, payu,
      });
    }

    // Wallet covered the full advance: the provider can see the booking immediately.
    await Notification.create({
      user: provider.user, title: 'New Paid Booking Request',
      message: `New booking ${booking.bookingId} for ${booking.category}`, type: 'booking',
      metadata: { bookingId: String(booking._id) },
    });
    await Notification.create({
      user: req.user._id, title: 'Service booked successfully',
      message: `Your ServDeal booking ${booking.bookingId} is confirmed. Your selected provider has received the request.`,
      type: 'booking', metadata: { bookingId: String(booking._id) },
    });
    const io = req.app.get('io');
    io?.to(`user:${provider.user}`).emit('booking:new', { bookingId: booking._id });
    return res.status(201).json({
      success: true, data: booking, requiresPayment: false,
      advanceAmount, walletPaidAmount, onlinePaidAmount: 0,
      dealCoinsRedeemed: coinRedemption?.coins || 0, dealCoinDiscountAmount: coinRedemption?.discountAmount || 0,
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
    if (coinRedemption?.redeemed) {
      await refundRedeemedDealCoins({ userId: req.user._id, bookingId: booking._id, reason: 'Booking setup/payment initiation failed' });
    }
    booking.status = 'cancelled';
    booking.paymentStatus = 'failed';
    booking.advancePaymentStatus = 'failed';
    await booking.save();
    throw error;
  }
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

  const walletPaidAmount = Number(booking.walletPaidAmount || 0);
  const isUnpaidPending = booking.status === 'pending'
    && booking.paymentStatus === 'pending'
    && walletPaidAmount === 0;
  const isConfirmedFailed = booking.paymentStatus === 'failed';

  if (walletPaidAmount > 0 && !isConfirmedFailed) {
    throw new AppError('Wallet amount must be fully refunded before this booking can be removed.', 409);
  }

  if (!isUnpaidPending && !isConfirmedFailed) {
    throw new AppError('Only unpaid pending bookings or confirmed failed bookings can be removed. Please wait for payment verification.', 409);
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

  await refundRedeemedDealCoins({
    userId: req.user._id, bookingId: booking._id,
    reason: `Customer removed failed booking ${booking.bookingId}`,
  });
  res.json({ success: true, message: 'Failed booking removed from your history.' });
});

export const getMyBookings = catchAsync(async (req, res) => {
  // Booking history contains payment state and must never be served from a stale 304 cache.
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.set('Pragma', 'no-cache');
  res.set('Expires', '0');
  // Repair legacy paid PayU bookings when the customer opens booking history.
  // This covers the case where PayU confirmed the Payment row but the request
  // crashed before the Booking document was updated.
  const paidAdvancePayments = await Payment.find({
    user: req.user._id,
    status: 'paid',
    $or: [
      { 'metadata.purpose': 'booking', 'metadata.bookingId': { $exists: true, $ne: '' } },
      { booking: { $exists: true, $ne: null } },
    ],
    $and: [{
      $or: [
        { 'metadata.paymentStage': 'advance' },
        { 'metadata.paymentStage': { $exists: false } },
        { 'metadata.paymentStage': null },
      ],
    }],
  }).select('booking metadata.bookingId metadata.paymentStage metadata.purpose').lean();
  const paidBookingIds = [...new Set(paidAdvancePayments
    .filter((payment) => payment.metadata?.paymentStage !== 'final'
      && (payment.metadata?.purpose === 'booking' || payment.booking))
    .map((payment) => String(payment.metadata?.bookingId || payment.booking || ''))
    .filter((id) => mongoose.Types.ObjectId.isValid(id)))];
  if (paidBookingIds.length) {
    const recoverableBookings = await Booking.find({
      _id: { $in: paidBookingIds },
      customer: req.user._id,
    });
    const io = req.app.get('io');
    for (const booking of recoverableBookings) {
      if (booking.paymentStatus !== 'paid' || booking.advancePaymentStatus !== 'paid' || booking.deletedAt) {
        booking.paymentStatus = 'paid';
        booking.advancePaymentStatus = 'paid';
        booking.deletedAt = null;
        booking.deletedBy = null;
        booking.deletionReason = '';
        booking.timeline ||= [];
        if (!booking.timeline.some((entry) => entry.note === 'Advance payment status repaired from confirmed PayU payment.')) {
          booking.timeline.push({ status: booking.status, note: 'Advance payment status repaired from confirmed PayU payment.' });
        }
        await booking.save();
      }
      if (booking.status === 'pending' && booking.provider) {
        const provider = await Provider.findById(booking.provider).select('user').lean();
        if (provider?.user) {
          const title = 'New Paid Booking Request';
          const message = `New booking ${booking.bookingId} for ${booking.category}`;
          const existing = await Notification.findOne({
            user: provider.user, type: 'booking',
            $or: [{ 'metadata.bookingId': String(booking._id) }, { title, message }],
          }).select('_id').lean();
          if (!existing) {
            await Notification.create({
              user: provider.user, title, message, type: 'booking',
              metadata: { bookingId: String(booking._id), source: 'customer_history_payment_recovery' },
            });
          }
          io?.to(`user:${provider.user}`).emit('booking:new', { bookingId: booking._id });
        }
      }
      await creditProviderEarningForBooking(booking._id);
    }
  }

  const filter = {
    customer: req.user._id,
    deletedAt: null,
    ...(paidBookingIds.length ? { $or: [{ _id: { $in: paidBookingIds } }, { deletedAt: null }] } : {}),
  };
  if (req.query.status && req.query.status !== 'all') {
    const statusGroups = { ongoing: ['on_the_way', 'arrived', 'in_progress'], completed: ['completed', 'paid'] };
    filter.status = statusGroups[req.query.status] ? { $in: statusGroups[req.query.status] } : req.query.status;
  }

  const bookings = await Booking.find(filter)
    .populate('service', 'name slug icon')
    .populate('customer', 'name avatar')
    .populate({ path: 'provider', select: 'fullName shopName profilePicture phone user', populate: { path: 'user', select: 'name avatar' } })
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
      // Keep the last known coordinate available for route rendering, but expose freshness separately.
      // The customer UI must label stale coordinates instead of silently removing the route.
      providerLocation: isEnRoute ? booking.providerLocation : null,
      locationFresh,
      locationAgeSeconds: locationAgeMs == null ? null : Math.max(0, Math.floor(locationAgeMs / 1000)),
      address: booking.address,
      provider: booking.provider,
      etaMinutes: locationFresh ? booking.etaMinutes : null,
    },
  });
});

export const getProviderBookings = catchAsync(async (req, res) => {
  const provider = await Provider.findOne({ user: req.user._id }).select('_id user');
  if (!provider) throw new AppError('Provider profile not found', 404);

  // PayU can mark the Payment record paid before a later booking write fails.
  // Treat a successful advance Payment as the source of truth and repair the
  // booking flags when the provider inbox is opened.
  const paidAdvancePayments = await Payment.find({
    status: 'paid',
    // Older payment rows may have Payment.booking populated but no metadata.bookingId/purpose.
    $or: [
      { 'metadata.purpose': 'booking', 'metadata.bookingId': { $exists: true, $ne: '' } },
      { booking: { $exists: true, $ne: null } },
    ],
    $and: [{
      $or: [
        { 'metadata.paymentStage': 'advance' },
        { 'metadata.paymentStage': { $exists: false } },
        { 'metadata.paymentStage': null },
      ],
    }],
  }).select('booking metadata.bookingId metadata.paymentStage metadata.purpose').lean();
  const paidBookingIds = [...new Set(paidAdvancePayments
    .filter((payment) => payment.metadata?.paymentStage !== 'final'
      && (payment.metadata?.purpose === 'booking' || payment.booking))
    .map((payment) => String(payment.metadata?.bookingId || payment.booking || ''))
    .filter((id) => mongoose.Types.ObjectId.isValid(id)))];

  const filter = {
    provider: provider._id,
    deletedAt: null,
    $or: [
      { paymentStatus: 'paid' },
      { advancePaymentStatus: 'paid' },
      ...(paidBookingIds.length ? [{ _id: { $in: paidBookingIds } }] : []),
    ],
  };
  if (req.query.status) filter.status = req.query.status;

  const bookings = await Booking.find(filter)
    .populate('service', 'name slug icon')
    .populate('customer', 'name phone avatar')
    .sort('-scheduledAt');

  const io = req.app.get('io');
  for (const booking of bookings) {
    const paymentIsConfirmed = paidBookingIds.includes(String(booking._id));
    if (paymentIsConfirmed && (booking.paymentStatus !== 'paid' || booking.advancePaymentStatus !== 'paid')) {
      booking.paymentStatus = 'paid';
      booking.advancePaymentStatus = 'paid';
      booking.deletedAt = null;
      booking.deletedBy = null;
      booking.deletionReason = '';
      booking.timeline ||= [];
      if (!booking.timeline.some((entry) => entry.note === 'Advance payment status repaired from confirmed PayU payment.')) {
        booking.timeline.push({ status: booking.status, note: 'Advance payment status repaired from confirmed PayU payment.' });
      }
      await booking.save();
    }

    if (booking.status !== 'pending' || booking.advancePaymentStatus !== 'paid') continue;
    const title = 'New Paid Booking Request';
    const message = `New booking ${booking.bookingId} for ${booking.category}`;
    const existing = await Notification.findOne({
      user: provider.user,
      type: 'booking',
      $or: [
        { 'metadata.bookingId': String(booking._id) },
        { title, message },
      ],
    }).select('_id').lean();
    if (!existing) {
      await Notification.create({
        user: provider.user, title, message, type: 'booking',
        metadata: { bookingId: String(booking._id), source: 'provider_inbox_recovery' },
      });
      io?.to(`user:${provider.user}`).emit('booking:new', { bookingId: booking._id });
    }
  }

  res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.set('Pragma', 'no-cache');
  res.set('Expires', '0');
  res.json({ success: true, data: bookings });
});

export const acceptBooking = catchAsync(async (req, res) => {
  const provider = await Provider.findOne({ user: req.user._id });
  if (!provider) throw new AppError('Provider not found', 404);

  const providerCoordinates = provider.currentLocation?.coordinates;
  const hasValidServiceLocation = Array.isArray(providerCoordinates)
    && providerCoordinates.length === 2
    && providerCoordinates.every(Number.isFinite)
    && !(providerCoordinates[0] === 0 && providerCoordinates[1] === 0);
  if (provider.verificationStatus !== 'verified'
    || provider.shopLocationVerificationStatus !== 'verified'
    || !provider.shopLocationVerifiedAt
    || !provider.isOnline
    || !hasValidServiceLocation) {
    throw new AppError('Your KYC and shop location must be admin-approved, your service location must be available, and your account must be online to accept a booking.', 403);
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

  const session = await mongoose.startSession();
  let booking;
  let refundAmount = 0;
  try {
    await session.withTransaction(async () => {
      const existingBooking = await Booking.findOne({
        _id: req.params.id, provider: provider._id, status: 'pending', paymentStatus: 'paid',
      }).session(session);
      if (!existingBooking) {
        throw new AppError('Booking is no longer available or its advance payment is not confirmed.', 409);
      }

      // Refund only confirmed collection. The wallet + booking state + Deal Coins
      // ledger are committed in one transaction so accept/reject cannot race.
      const recordedCollection = Math.round((
        Number(existingBooking.walletPaidAmount || 0) + Number(existingBooking.onlinePaidAmount || 0)
      ) * 100) / 100;
      refundAmount = recordedCollection > 0
        ? recordedCollection
        : Math.round(Number(existingBooking.advanceAmount || 0) * 100) / 100;
      if (!Number.isFinite(refundAmount) || refundAmount <= 0) {
        throw new AppError('Confirmed collection amount is missing; booking was not cancelled. Please reconcile the payment first.', 409);
      }

      // Claim the pending booking first inside the transaction. A concurrent
      // accept can no longer win after the refund has been committed.
      booking = await Booking.findOneAndUpdate(
        { _id: existingBooking._id, provider: provider._id, status: 'pending', paymentStatus: 'paid' },
        {
          $set: { status: 'cancelled', paymentStatus: 'refunded', advancePaymentStatus: 'refunded' },
          $push: { timeline: { status: 'cancelled', note: 'Provider declined the booking; confirmed payment returned to wallet' } },
        },
        { returnDocument: 'after', session }
      );
      if (!booking) throw new AppError('Booking was accepted or changed by another request. Refresh before retrying.', 409);

      const transactionId = `BOOKING-REFUND-${booking._id}`;
      const existingRefund = await WalletTransaction.findOne({
        user: booking.customer, type: 'refund', status: 'success',
        $or: [
          { transactionId },
          { 'metadata.bookingId': String(booking._id), 'metadata.source': 'booking_failure_refund' },
        ],
      }).session(session);
      if (existingRefund) {
        if (Math.round(Number(existingRefund.amount) * 100) !== Math.round(refundAmount * 100)) {
          throw new AppError('A different wallet refund is already recorded for this booking. Manual reconciliation is required.', 409);
        }
      } else {
        let wallet = await Wallet.findOne({ user: booking.customer }).session(session);
        if (!wallet) {
          const created = await Wallet.create([{ user: booking.customer, balance: 0 }], { session });
          wallet = created[0];
        }
        const updatedWallet = await Wallet.findOneAndUpdate(
          { _id: wallet._id },
          { $inc: { balance: refundAmount } },
          { returnDocument: 'after', session }
        );
        await WalletTransaction.create([{
          user: booking.customer, wallet: updatedWallet._id, transactionId, amount: refundAmount,
          type: 'refund', status: 'success',
          description: `Wallet refund for provider-declined booking ${booking.bookingId}`,
          metadata: { source: 'booking_failure_refund', bookingId: String(booking._id), idempotencyKey: transactionId, withdrawable: false },
          processedAt: new Date(),
        }], { session });
        await User.findByIdAndUpdate(booking.customer, { $inc: { walletBalance: refundAmount } }, { session });
        await Notification.create([{
          user: booking.customer, title: 'Booking Wallet Refund',
          message: `₹${refundAmount.toLocaleString('en-IN')} has been returned to your wallet.`,
          type: 'payment', metadata: { transactionId, bookingId: String(booking._id), amount: refundAmount },
        }], { session });
      }

      // Restore the exact redeemed coin amount in the same transaction.
      const coinDebit = await DealCoinTransaction.findOne({
        user: booking.customer, booking: booking._id, type: 'debit', status: 'success',
      }).session(session);
      if (coinDebit) {
        const coinRefund = await DealCoinTransaction.findOne({
          booking: booking._id, type: 'refund',
        }).session(session);
        if (!coinRefund) {
          await DealCoinTransaction.create([{
            user: booking.customer, booking: booking._id,
            transactionId: `DEALCOIN-REFUND-${booking._id}`,
            coins: coinDebit.coins, type: 'refund', status: 'success',
            description: `Provider declined booking ${booking.bookingId}: restored ${coinDebit.coins} Deal Coins`,
            metadata: { reversesTransactionId: coinDebit.transactionId },
          }], { session });
        }
      }

      await Provider.updateOne({ _id: provider._id }, { $inc: { cancelledJobs: 1 } }, { session });
      await Notification.create([{
        user: booking.customer,
        title: 'Booking Declined',
        message: `Your booking ${booking.bookingId} was declined by the provider. ₹${refundAmount.toFixed(2)} has been returned to your ServDeal wallet. Please choose another available provider or contact support.`,
        type: 'booking', metadata: { bookingId: String(booking._id) },
      }], { session });
    });
  } finally {
    await session.endSession();
  }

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
  await Notification.create({ user: booking.customer, title: 'Provider on the way', message: `Your ServDeal provider is on the way for booking ${booking.bookingId}.`, type: 'booking', metadata: { bookingId: String(booking._id) } });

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
  await Notification.create({ user: booking.customer, title: 'Provider has arrived', message: `Your ServDeal provider has arrived for booking ${booking.bookingId}.`, type: 'booking', metadata: { bookingId: String(booking._id) } });
  res.json({ success: true, data: booking });
});

export const sendBookingStartOTP = catchAsync(async (req, res) => {
  const booking = await Booking.findOne({
    _id: req.params.id,
    customer: req.user._id,
    status: 'arrived',
  });
  if (!booking) throw new AppError('OTP can be requested only for your booking after the provider arrives.', 404);

  const customer = await User.findById(req.user._id).select('email');
  if (!customer?.email || customer.email.endsWith('@servdeal.temp')) throw new AppError('Add a valid email address to your account before requesting the service-start OTP.', 400);

  const otp = await generateBookingStartOTP(booking._id);
  const delivery = await deliverBookingOtp({
    email: customer.email, otp, purpose: 'service-start',
    label: 'Booking start OTP',
  });
  if (!delivery.sentVia.length) {
    await BookingOTP.deleteOne({ booking: booking._id });
    throw new AppError(`OTP delivery failed (${delivery.errorCode || 'DELIVERY_FAILED'}). Check the ServDeal email sender configuration and provider logs.`, 503);
  }

  res.json({ success: true, sentVia: delivery.sentVia, sentTo: delivery.sentTo, message: `Service-start OTP sent to your registered email.` });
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
  await Notification.create({ user: booking.customer, title: 'Service work started', message: `Work has started for your ServDeal booking ${booking.bookingId}.`, type: 'booking', metadata: { bookingId: String(booking._id) } });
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
  if (!hasAllowedImageSignature(req.file.buffer, req.file.mimetype)) {
    throw new AppError('Uploaded work photo is not a valid JPG, PNG or WEBP image.', 400);
  }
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

  const customer = await User.findById(req.user._id).select('email');
  if (!customer?.email || customer.email.endsWith('@servdeal.temp')) throw new AppError('Add a valid email address to your account before requesting the completion OTP.', 400);

  const otp = await generateBookingCompleteOTP(booking._id);
  const delivery = await deliverBookingOtp({
    email: customer.email, otp, purpose: 'service-completion',
    label: 'Booking completion OTP',
  });
  if (!delivery.sentVia.length) {
    await BookingOTP.updateOne(
      { booking: booking._id },
      { $unset: { completeOTP: 1, completeOTPExpires: 1 }, $set: { completeOTPVerified: false } }
    );
    throw new AppError(`OTP delivery failed (${delivery.errorCode || 'DELIVERY_FAILED'}). Check the ServDeal email sender configuration and provider logs.`, 503);
  }

  res.json({ success: true, sentVia: delivery.sentVia, sentTo: delivery.sentTo, message: `Service-completion OTP sent to your registered email.` });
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
  // Credits only if the full customer amount has actually been collected.
  await creditProviderEarningForBooking(booking._id);
  if (isBookingFullyPaidForReferral(booking)) {
    await awardFirstPaidBookingReferral({ customerId: booking.customer, bookingId: booking._id, io: req.app.get('io') });
    await awardDealCoinsForBooking({ bookingId: booking._id, io: req.app.get('io') });
  }

  provider.completedJobs += 1;
  await provider.save();

  const io = req.app.get('io');
  io?.to(`user:${booking.customer}`).emit('booking:completed', { bookingId: booking._id });
  io?.to(`booking:${booking._id}`).emit('booking:completed', { bookingId: booking._id });
  await Notification.create({ user: booking.customer, title: 'Service completed', message: `Your ServDeal booking ${booking.bookingId} has been completed. Please review the service and settle any remaining balance.`, type: 'booking', metadata: { bookingId: String(booking._id) } });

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
  const advance = Number(booking.advanceAmount || 0);
  const balance = Math.max(0, total - advance);
  if (balance < 1) throw new AppError('No cash balance is due for this booking.', 400);

  booking.finalPaymentStatus = 'paid';
  pushTimeline(booking, 'paid', `Cash balance of ₹${balance.toFixed(2)} received by provider`);
  await booking.save();
  await creditProviderEarningForBooking(booking._id);
  await awardFirstPaidBookingReferral({ customerId: booking.customer, bookingId: booking._id, io: req.app.get('io') });
  await awardDealCoinsForBooking({ bookingId: booking._id, io: req.app.get('io') });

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
  const bookings = await Booking.find()
    .populate('service', 'name')
    .populate('customer', 'name')
    .populate({ path: 'provider', select: 'fullName shopName' })
    .sort('-createdAt')
    .limit(100);
  res.json({ success: true, data: bookings });
});
