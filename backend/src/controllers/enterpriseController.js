import mongoose from 'mongoose';
import Booking from '../models/Booking.js';
import Provider from '../models/Provider.js';
import Service from '../models/Service.js';
import User from '../models/User.js';
import Wallet from '../models/Wallet.js';
import Payment from '../models/Payment.js';
import Notification from '../models/Notification.js';
import SubscriptionPlan from '../models/SubscriptionPlan.js';
import UserSubscription from '../models/UserSubscription.js';
import Withdrawal from '../models/Withdrawal.js';
import DynamicPricing from '../models/DynamicPricing.js';
import TrustReport from '../models/TrustReport.js';
import Review from '../models/Review.js';
import { catchAsync } from '../utils/catchAsync.js';
import { AppError } from '../utils/AppError.js';
import { findRankedProviders } from '../services/rankingService.js';
import { autoAssignBooking, acceptBookingOffer, rejectBookingOffer } from '../services/assignmentService.js';
import { calculateDynamicPrice } from '../services/pricingService.js';
import { generateBookingStartOTP, verifyBookingStartOTP, generateBookingCompleteOTP, verifyBookingCompleteOTP } from '../services/otpService.js';
import { detectFakeReview, detectFakeBooking, detectDuplicateAccount } from '../services/trustService.js';
import { getAdminAnalytics, getProviderAnalytics, getCustomerAnalytics } from '../services/analyticsService.js';
import { sendPushNotification, notifyCustomerBooking } from '../services/pushNotificationService.js';
import { calculateCommission } from '../services/paymentService.js';

// ========== SMART RANKING ==========
export const getRankedProviders = catchAsync(async (req, res) => {
  const { serviceId, lat, lng, radius = 20 } = req.query;
  if (!serviceId || !lat || !lng) throw new AppError('serviceId, lat, and lng are required', 400);

  const ranked = await findRankedProviders({
    serviceId,
    customerLat: parseFloat(lat),
    customerLng: parseFloat(lng),
    radiusKm: parseInt(radius),
    limit: 20,
  });

  res.json({ success: true, data: ranked });
});

// ========== AUTO ASSIGNMENT ==========
export const triggerAutoAssign = catchAsync(async (req, res) => {
  const booking = await Booking.findById(req.params.id);
  if (!booking) throw new AppError('Booking not found', 404);
  if (req.user.role === 'customer' && String(booking.customer) !== String(req.user._id)) {
    throw new AppError('Not authorized to assign this booking.', 403);
  }
  if (booking.provider) throw new AppError('Already assigned', 400);

  const io = req.app.get('io');
  const ranked = await autoAssignBooking(booking._id, io);
  res.json({ success: true, message: 'Auto-assignment triggered', data: ranked });
});

export const providerAcceptBooking = catchAsync(async (req, res) => {
  const provider = await Provider.findOne({ user: req.user._id });
  if (!provider) throw new AppError('Provider not found', 404);

  const io = req.app.get('io');
  const result = await acceptBookingOffer(req.params.id, provider._id, io);
  if (!result.success) throw new AppError(result.message, 400);
  res.json(result);
});

export const providerRejectBooking = catchAsync(async (req, res) => {
  const provider = await Provider.findOne({ user: req.user._id });
  if (!provider) throw new AppError('Provider not found', 404);

  const result = await rejectBookingOffer(req.params.id, provider._id);
  res.json(result);
});

// ========== EMERGENCY BOOKING ==========
export const createEmergencyBooking = catchAsync(async (req, res) => {
  const service = await Service.findById(req.body.serviceId);
  if (!service) throw new AppError('Service not found', 404);

  const amount = req.body.amount || service.basePrice;
  const { commission, providerEarning } = calculateCommission(amount);

  const booking = await Booking.create({
    customer: req.user._id,
    service: service._id,
    scheduledAt: new Date(Date.now() + 15 * 60 * 1000),
    address: req.body.address,
    amount,
    commission,
    providerEarning,
    paymentMethod: req.body.paymentMethod || 'cod',
    status: 'pending',
    isEmergency: true,
    assignmentRadiusKm: req.body.radius || 10,
    notes: req.body.notes || 'Emergency booking',
    timeline: [{ status: 'pending', note: 'Emergency booking created' }],
  });

  const io = req.app.get('io');
  await autoAssignBooking(booking._id, io);

  await Notification.create({
    user: req.user._id,
    title: 'Emergency Booking Placed',
    message: `We are finding the nearest provider for ${service.name}`,
    type: 'booking',
  });

  res.status(201).json({ success: true, data: booking });
});

// ========== DYNAMIC PRICING ==========
export const getDynamicPrice = catchAsync(async (req, res) => {
  const { serviceId, lat, lng, basePrice, isEmergency } = req.body;
  if (!serviceId || !lat || !lng || !basePrice) throw new AppError('Missing required fields', 400);

  const price = await calculateDynamicPrice({
    serviceId,
    customerLat: parseFloat(lat),
    customerLng: parseFloat(lng),
    basePrice: parseFloat(basePrice),
    isEmergency: isEmergency === true,
  });

  res.json({ success: true, data: price });
});

export const createPricingRule = catchAsync(async (req, res) => {
  const rule = await DynamicPricing.create(req.body);
  res.status(201).json({ success: true, data: rule });
});

export const getPricingRules = catchAsync(async (req, res) => {
  const rules = await DynamicPricing.find().populate('service', 'name').sort('-createdAt');
  res.json({ success: true, data: rules });
});

// ========== OTP SECURITY ==========
export const generateStartOTP = catchAsync(async (req, res) => {
  const booking = await Booking.findOne({ _id: req.params.id, customer: req.user._id });
  if (!booking) throw new AppError('Booking not found', 404);
  if (booking.status !== 'upcoming') throw new AppError('Booking must be accepted before the start OTP can be generated.', 409);

  const otp = await generateBookingStartOTP(booking._id);
  await Notification.create({
    user: booking.customer,
    title: 'Job Start OTP',
    message: `Your OTP to start booking ${booking.bookingId} is ${otp}. Share it only with your assigned provider.`,
    type: 'otp',
  });

  res.json({ success: true, message: 'Start OTP generated', data: { otp } });
});

export const verifyStartOTP = catchAsync(async (req, res) => {
  const provider = await Provider.findOne({ user: req.user._id });
  if (!provider) throw new AppError('Provider profile not found', 404);
  const booking = await Booking.findOne({ _id: req.params.id, provider: provider._id, status: 'upcoming' });
  if (!booking) throw new AppError('Assigned upcoming booking not found.', 404);

  const valid = await verifyBookingStartOTP(booking._id, req.body.otp);
  if (!valid) throw new AppError('Invalid, expired, or already used OTP', 400);

  booking.status = 'on_the_way';
  booking.otpVerifiedStart = true;
  booking.timeline.push({ status: 'on_the_way', note: 'Customer start OTP verified by assigned provider' });
  await booking.save();

  const io = req.app.get('io');
  io?.to(`booking:${booking._id}`).emit('booking:started', booking);
  io?.to(`user:${booking.customer}`).emit('booking:started', { bookingId: booking._id, status: booking.status });
  res.json({ success: true, message: 'Job start confirmed', data: booking });
});

export const generateCompleteOTP = catchAsync(async (req, res) => {
  const booking = await Booking.findOne({ _id: req.params.id, customer: req.user._id });
  if (!booking) throw new AppError('Booking not found', 404);
  if (booking.status !== 'in_progress') throw new AppError('Job must be in progress before completion can be confirmed.', 409);

  const otp = await generateBookingCompleteOTP(booking._id);
  await Notification.create({
    user: booking.customer,
    title: 'Job Completion OTP',
    message: `Your OTP to confirm completion of booking ${booking.bookingId} is ${otp}. Share it only after the work is finished.`,
    type: 'otp',
  });

  res.json({ success: true, message: 'Completion OTP generated', data: { otp } });
});

export const verifyCompleteOTP = catchAsync(async (req, res) => {
  const provider = await Provider.findOne({ user: req.user._id });
  if (!provider) throw new AppError('Provider profile not found', 404);
  const booking = await Booking.findOne({ _id: req.params.id, provider: provider._id, status: 'in_progress' });
  if (!booking) throw new AppError('Assigned in-progress booking not found.', 404);
  if (!(booking.workPhotos || []).some((url) => typeof url === 'string' && url.startsWith('https://'))) {
    throw new AppError('Upload completion proof before confirming the job.', 409);
  }

  const finalAmount = Number(booking.finalAmount ?? booking.estimatedAmount ?? 0);
  if (!Number.isFinite(finalAmount) || finalAmount <= 0) {
    throw new AppError('Provider must save a valid final service amount before completion.', 409);
  }

  const valid = await verifyBookingCompleteOTP(booking._id, req.body.otp);
  if (!valid) throw new AppError('Invalid, expired, or already used OTP', 400);

  booking.status = 'completed';
  booking.otpVerifiedComplete = true;
  booking.finalAmount = finalAmount;
  booking.timeline.push({ status: 'completed', note: 'Customer completion OTP verified by assigned provider' });
  await booking.save();

  provider.completedJobs = Number(provider.completedJobs || 0) + 1;
  await provider.save();

  const io = req.app.get('io');
  io?.to(`booking:${booking._id}`).emit('booking:completed', booking);
  await notifyCustomerBooking(booking.customer, 'Job Completed', `Your booking ${booking.bookingId} has been completed`, booking, io);

  res.json({ success: true, message: 'Job completion confirmed', data: booking });
});

// ========== SUBSCRIPTION PLANS ==========
export const getSubscriptionPlans = catchAsync(async (req, res) => {
  const plans = await SubscriptionPlan.find({ targetRole: req.query.role || 'provider', isActive: true }).sort('displayOrder');
  res.json({ success: true, data: plans });
});

export const createSubscriptionPlan = catchAsync(async (req, res) => {
  const plan = await SubscriptionPlan.create(req.body);
  res.status(201).json({ success: true, data: plan });
});

export const subscribeToPlan = catchAsync(async (req, res) => {
  const plan = await SubscriptionPlan.findById(req.body.planId);
  if (!plan) throw new AppError('Plan not found', 404);

  const endDate = new Date(Date.now() + plan.durationDays * 24 * 60 * 60 * 1000);
  const subscription = await UserSubscription.create({
    user: req.user._id,
    plan: plan._id,
    endDate,
    status: 'active',
  });

  if (req.user.role === 'provider') {
    const provider = await Provider.findOneAndUpdate(
      { user: req.user._id },
      { subscriptionStatus: 'active', subscriptionExpiresAt: endDate },
      { returnDocument: 'after' }
    );
    if (provider) {
      provider.isFeatured = plan.benefits?.featuredProfile || false;
      await provider.save();
    }
  }

  res.status(201).json({ success: true, data: subscription });
});

export const getMySubscription = catchAsync(async (req, res) => {
  const subscription = await UserSubscription.findOne({ user: req.user._id, status: 'active' })
    .populate('plan')
    .sort('-createdAt');
  res.json({ success: true, data: subscription });
});

// ========== WORKER WALLET & WITHDRAWALS ==========
export const getWorkerWallet = catchAsync(async (req, res) => {
  let wallet = await Wallet.findOne({ user: req.user._id });
  if (!wallet) wallet = await Wallet.create({ user: req.user._id, role: req.user.role });
  res.json({ success: true, data: wallet });
});

export const requestWithdrawal = catchAsync(async (req, res) => {
  const { amount, method } = req.body;
  if (!amount || amount < 100) throw new AppError('Minimum withdrawal is 100', 400);

  let wallet = await Wallet.findOne({ user: req.user._id });
  if (!wallet || wallet.balance < amount) throw new AppError('Insufficient balance', 400);

  const provider = await Provider.findOne({ user: req.user._id });

  const withdrawal = await Withdrawal.create({
    user: req.user._id,
    provider: provider?._id,
    amount,
    method,
    bankDetails: provider?.bankDetails || req.body.bankDetails,
  });

  wallet.balance -= amount;
  wallet.pendingBalance += amount;
  wallet.transactions.push({
    type: 'withdrawal',
    amount,
    status: 'pending',
    description: 'Withdrawal request',
    withdrawal: withdrawal._id,
  });
  await wallet.save();

  res.status(201).json({ success: true, data: withdrawal });
});

export const getWithdrawals = catchAsync(async (req, res) => {
  const filter = req.user.role === 'admin' ? {} : { user: req.user._id };
  const withdrawals = await Withdrawal.find(filter).sort('-createdAt');
  res.json({ success: true, data: withdrawals });
});

export const updateWithdrawalStatus = catchAsync(async (req, res) => {
  const { status, rejectionReason, transactionRef } = req.body;
  const withdrawal = await Withdrawal.findById(req.params.id);
  if (!withdrawal) throw new AppError('Withdrawal not found', 404);

  withdrawal.status = status;
  if (rejectionReason) withdrawal.rejectionReason = rejectionReason;
  if (transactionRef) withdrawal.transactionRef = transactionRef;
  withdrawal.processedAt = new Date();
  withdrawal.processedBy = req.user._id;
  await withdrawal.save();

  const wallet = await Wallet.findOne({ user: withdrawal.user });
  if (wallet) {
    wallet.pendingBalance -= withdrawal.amount;
    if (status === 'approved' || status === 'processed') {
      wallet.totalWithdrawn += withdrawal.amount;
      wallet.transactions.push({
        type: 'withdrawal',
        amount: withdrawal.amount,
        status: 'completed',
        description: 'Withdrawal processed',
        withdrawal: withdrawal._id,
      });
    } else if (status === 'rejected') {
      wallet.balance += withdrawal.amount;
      wallet.transactions.push({
        type: 'withdrawal',
        amount: withdrawal.amount,
        status: 'failed',
        description: `Withdrawal rejected: ${rejectionReason}`,
        withdrawal: withdrawal._id,
      });
    }
    await wallet.save();
  }

  res.json({ success: true, data: withdrawal });
});

// ========== TRUST & SAFETY ==========
export const runTrustCheck = catchAsync(async (req, res) => {
  const { type, targetId } = req.body;

  let result;
  if (type === 'review') {
    const review = await Review.findById(targetId);
    if (!review) throw new AppError('Review not found', 404);
    result = await detectFakeReview(review);
  } else if (type === 'booking') {
    const booking = await Booking.findById(targetId);
    if (!booking) throw new AppError('Booking not found', 404);
    result = await detectFakeBooking(booking);
  } else if (type === 'user') {
    const user = await User.findById(targetId);
    if (!user) throw new AppError('User not found', 404);
    result = await detectDuplicateAccount(user);
  } else {
    throw new AppError('Invalid trust check type', 400);
  }

  res.json({ success: true, data: { issues: result } });
});

export const getTrustReports = catchAsync(async (req, res) => {
  const reports = await TrustReport.find().populate('targetUser', 'name email').populate('targetProvider', 'businessName').sort('-createdAt');
  res.json({ success: true, data: reports });
});

export const updateTrustReport = catchAsync(async (req, res) => {
  const report = await TrustReport.findByIdAndUpdate(
    req.params.id,
    { status: req.body.status, reviewedBy: req.user._id, reviewedAt: new Date(), actionTaken: req.body.actionTaken },
    { returnDocument: 'after' }
  );
  res.json({ success: true, data: report });
});

// ========== ANALYTICS ==========
export const getAnalytics = catchAsync(async (req, res) => {
  let data;
  if (req.user.role === 'admin') {
    data = await getAdminAnalytics();
  } else if (req.user.role === 'provider') {
    const provider = await Provider.findOne({ user: req.user._id });
    if (!provider) throw new AppError('Provider profile not found', 404);
    data = await getProviderAnalytics(provider._id);
  } else {
    data = await getCustomerAnalytics(req.user._id);
  }
  res.json({ success: true, data });
});

// ========== REAL-TIME TRACKING ==========
export const updateProviderLocation = catchAsync(async (req, res) => {
  const lat = Number(req.body.lat);
  const lng = Number(req.body.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    throw new AppError('Valid GPS latitude and longitude are required.', 400);
  }

  const provider = await Provider.findOne({ user: req.user._id });
  if (!provider) throw new AppError('Provider profile not found', 404);

  provider.currentLocation = { type: 'Point', coordinates: [lng, lat] };
  provider.locationUpdatedAt = new Date();
  provider.lastOnlineAt = new Date();
  await provider.save();

  let updatedBooking = null;
  if (req.body.bookingId) {
    updatedBooking = await Booking.findOne({
      _id: req.body.bookingId,
      provider: provider._id,
      status: { $in: ['on_the_way', 'arrived', 'in_progress'] },
    });
    if (!updatedBooking) throw new AppError('Active booking assigned to this provider was not found.', 404);

    updatedBooking.providerLocation = { lat, lng, updatedAt: new Date() };
    if (updatedBooking.status === 'arrived' || updatedBooking.status === 'in_progress') {
      updatedBooking.etaMinutes = 0;
    } else if (Number.isFinite(Number(updatedBooking.address?.lat)) && Number.isFinite(Number(updatedBooking.address?.lng))) {
      const distance = calculateDistance(lat, lng, Number(updatedBooking.address.lat), Number(updatedBooking.address.lng));
      updatedBooking.etaMinutes = Math.max(1, Math.ceil((distance / 25) * 60));
    }
    await updatedBooking.save();

    const io = req.app.get('io');
    const payload = { bookingId: updatedBooking._id, lat, lng, etaMinutes: updatedBooking.etaMinutes, updatedAt: updatedBooking.providerLocation.updatedAt };
    io?.to(`booking:${updatedBooking._id}`).emit('booking:location', payload);
    io?.to(`user:${updatedBooking.customer}`).emit('booking:location', payload);
  }

  res.json({ success: true, data: { provider, booking: updatedBooking } });
});
function calculateDistance(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}
