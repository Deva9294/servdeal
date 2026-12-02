import mongoose from 'mongoose';
import Booking from '../models/Booking.js';
import Service from '../models/Service.js';
import Provider from '../models/Provider.js';
import Payment from '../models/Payment.js';
import Notification from '../models/Notification.js';
import { catchAsync } from '../utils/catchAsync.js';
import { AppError } from '../utils/AppError.js';
import { buildPayuPayload, isPayuConfigured } from '../services/paymentService.js';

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

const createPayuOrderForBooking = async (booking, user) => {
  const payAmount = booking.advanceAmount || booking.estimatedAmount || 0;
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
    metadata: { purpose: 'booking', bookingId: String(booking._id) },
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
  if (!scheduledAt || !Number.isFinite(new Date(scheduledAt).getTime())) throw new AppError('Valid date and time are required.', 400);
  if (!address?.line1 || address.lat == null || address.lng == null) throw new AppError('Service address and live location are required.', 400);
  const customerLat = Number(address.lat), customerLng = Number(address.lng);
  if (!Number.isFinite(customerLat) || !Number.isFinite(customerLng) || customerLat < -90 || customerLat > 90 || customerLng < -180 || customerLng > 180) throw new AppError('Invalid customer coordinates.', 400);
  if (!['payu', 'cod'].includes(paymentMethod)) throw new AppError('Choose Full Online or COD for parts.', 400);

  const service = mongoose.Types.ObjectId.isValid(serviceId) ? await Service.findById(serviceId) : await Service.findOne({ slug: serviceId });
  if (!service || !service.isActive) throw new AppError('Active service not found.', 404);
  const provider = await Provider.findById(providerId);
  if (!provider || provider.verificationStatus !== 'verified' || !provider.isOnline) throw new AppError('Selected provider is not verified and online.', 400);
  if (!provider.currentLocation?.coordinates || provider.currentLocation.coordinates.length !== 2 || !provider.locationUpdatedAt || Date.now() - new Date(provider.locationUpdatedAt).getTime() > 10 * 60 * 1000) throw new AppError('Provider location is unavailable or stale. Choose another provider.', 400);

  const [providerLng, providerLat] = provider.currentLocation.coordinates;
  const km = distanceKm({ lat: customerLat, lng: customerLng }, { lat: providerLat, lng: providerLng });
  const allowedKm = Math.min(20, Number(provider.serviceRadiusKm || 20));
  if (km > allowedKm) throw new AppError('Provider is outside the allowed service radius.', 400);

  const travelCharge = Math.round(km * Number(provider.travelRatePerKm || 0) * 100) / 100;
  const labourCharge = Number(provider.labourCharge || 0);
  const partsEstimate = Math.max(0, Number(service.basePrice || 0));
  const advanceAmount = Math.round((travelCharge + labourCharge) * 100) / 100;
  if (advanceAmount < 1) throw new AppError('Provider pricing is incomplete. Ask the provider to set travel and labour charges.', 400);

  const slot = timeSlot || time || '';
  const scheduleDate = new Date(scheduledAt);
  const dayStart = new Date(scheduleDate); dayStart.setHours(0, 0, 0, 0);
  const dayEnd = new Date(scheduleDate); dayEnd.setHours(23, 59, 59, 999);
  const existing = await Booking.findOne({ provider: provider._id, scheduledAt: { $gte: dayStart, $lte: dayEnd }, timeSlot: slot, status: { $nin: ['cancelled'] } });
  if (existing) throw new AppError('Provider is already booked for this date and time.', 409);

  const booking = await Booking.create({
    customer: req.user._id, service: service._id, category: service.name, provider: provider._id,
    scheduledAt: scheduleDate, timeSlot: slot, address, customerNotes: customerNotes || '',
    estimatedAmount: travelCharge + labourCharge + partsEstimate,
    travelDistanceKm: Math.round(km * 100) / 100, travelRatePerKm: Number(provider.travelRatePerKm || 0),
    travelCharge, labourCharge, estimatedPartsAmount: partsEstimate, advanceAmount,
    pricingBreakdown: { travel: travelCharge, labour: labourCharge, estimatedParts: partsEstimate, advanceDueNow: advanceAmount, remainingPartsPaymentMode: paymentMethod === 'cod' ? 'cash_after_work' : 'online_after_work' },
    paymentMethod, status: 'pending', paymentStatus: 'pending',
    timeline: [{ status: 'pending', note: 'Only travel and labour advance is due now; actual work and parts are billed after service' }],
  });

  // Never notify or expose the request to a provider until PayU confirms the advance.
  const { payu } = await createPayuOrderForBooking(booking, req.user);
  return res.status(201).json({ success: true, data: booking, requiresPayment: true, advanceAmount, pricing: booking.pricingBreakdown, payu });
});


export const getMyBookings = catchAsync(async (req, res) => {
  const filter = { customer: req.user._id };
  if (req.query.status && req.query.status !== 'all') filter.status = req.query.status;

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
    .populate({ path: 'provider', select: 'fullName shopName currentLocation profilePicture phone' });
  if (!booking) throw new AppError('Booking not found', 404);

  const isCustomer = String(booking.customer) === String(req.user._id);
  if (!isCustomer && !['admin', 'superadmin'].includes(req.user.role)) {
    throw new AppError('Not authorized', 403);
  }

  if (!['upcoming', 'in_progress'].includes(booking.status)) {
    throw new AppError('Live tracking is available only when provider is assigned or en route.', 400);
  }

  res.json({
    success: true,
    data: {
      bookingId: booking.bookingId,
      status: booking.status,
      providerLocation: booking.providerLocation,
      address: booking.address,
      provider: booking.provider,
      etaMinutes: booking.etaMinutes,
    },
  });
});

export const getProviderBookings = catchAsync(async (req, res) => {
  const provider = await Provider.findOne({ user: req.user._id });
  if (!provider) throw new AppError('Provider profile not found', 404);

  const filter = { provider: provider._id };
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

  const booking = await Booking.findOne({ _id: req.params.id, provider: provider._id });
  if (!booking) throw new AppError('Booking not found', 404);
  if (booking.status !== 'pending') throw new AppError('Booking already responded', 400);
  if (booking.paymentStatus !== 'paid') {
    throw new AppError('Customer payment pending. Cannot accept yet.', 400);
  }

  booking.status = 'upcoming';
  pushTimeline(booking, 'upcoming', 'Provider accepted the booking');
  await booking.save();

  const io = req.app.get('io');
  io?.to(`user:${booking.customer}`).emit('booking:accepted', { bookingId: booking._id });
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

  const booking = await Booking.findOne({ _id: req.params.id, provider: provider._id });
  if (!booking) throw new AppError('Booking not found', 404);
  if (booking.status !== 'pending') throw new AppError('Booking already responded', 400);

  booking.status = 'cancelled';
  pushTimeline(booking, 'cancelled', 'Provider declined the booking');
  await booking.save();

  const io = req.app.get('io');
  io?.to(`user:${booking.customer}`).emit('booking:rejected', { bookingId: booking._id });

  res.json({ success: true, data: booking });
});

export const startJob = catchAsync(async (req, res) => {
  const provider = await Provider.findOne({ user: req.user._id });
  if (!provider) throw new AppError('Provider not found', 404);

  const booking = await Booking.findOne({ _id: req.params.id, provider: provider._id });
  if (!booking) throw new AppError('Booking not found', 404);
  if (booking.status !== 'upcoming') throw new AppError('Booking not ready to start', 400);

  const { lat, lng } = req.body;
  booking.status = 'in_progress';
  if (lat != null && lng != null) {
    booking.providerLocation = { lat, lng, updatedAt: new Date() };
  }
  pushTimeline(booking, 'in_progress', 'Provider started and is on the way');
  await booking.save();

  const io = req.app.get('io');
  io?.to(`user:${booking.customer}`).emit('booking:started', { bookingId: booking._id });

  res.json({ success: true, data: booking });
});

export const updateJobLocation = catchAsync(async (req, res) => {
  const { lat, lng } = req.body;
  if (lat == null || lng == null) throw new AppError('lat and lng are required', 400);

  const provider = await Provider.findOne({ user: req.user._id });
  if (!provider) throw new AppError('Provider not found', 404);

  const booking = await Booking.findOne({ _id: req.params.id, provider: provider._id, status: 'in_progress' });
  if (!booking) throw new AppError('Active booking not found', 404);

  booking.providerLocation = { lat, lng, updatedAt: new Date() };
  await provider.updateOne({
    currentLocation: { type: 'Point', coordinates: [lng, lat] },
    locationUpdatedAt: new Date(),
  });
  await booking.save();

  const io = req.app.get('io');
  io?.to(`user:${booking.customer}`).emit('booking:location', {
    bookingId: booking._id,
    lat,
    lng,
    updatedAt: booking.providerLocation.updatedAt,
  });

  res.json({ success: true, data: booking.providerLocation });
});

export const completeJob = catchAsync(async (req, res) => {
  const provider = await Provider.findOne({ user: req.user._id });
  if (!provider) throw new AppError('Provider not found', 404);

  const booking = await Booking.findOne({ _id: req.params.id, provider: provider._id });
  if (!booking) throw new AppError('Booking not found', 404);
  if (booking.status !== 'in_progress') throw new AppError('Job not in progress', 400);
  if (booking.paymentStatus !== 'paid') throw new AppError('Online travel and labour advance must be paid before completion.', 400);
  if (booking.balanceAmount > 0 && !['paid', 'cash_confirmed'].includes(booking.balancePaymentStatus)) {
    throw new AppError('The final service balance must be settled before completion.', 400);
  }
  if (!booking.customerCompletionApprovedAt) throw new AppError('Customer completion approval is required.', 400);

  booking.status = 'completed';
  booking.finalAmount = Number(booking.advanceAmount || 0) + Number(booking.balanceAmount || 0);
  pushTimeline(booking, 'completed', 'Service completed successfully');
  await booking.save();

  provider.completedJobs += 1;
  await provider.save();

  const io = req.app.get('io');
  io?.to(`user:${booking.customer}`).emit('booking:completed', { bookingId: booking._id });

  res.json({ success: true, data: booking });
});


export const submitPartsBill = catchAsync(async (req, res) => {
  const provider = await Provider.findOne({ user: req.user._id });
  if (!provider) throw new AppError('Provider not found', 404);
  const booking = await Booking.findOne({ _id: req.params.id, provider: provider._id });
  if (!booking) throw new AppError('Booking not found', 404);
  if (booking.status !== 'in_progress') throw new AppError('Parts bill can be submitted only while work is in progress.', 400);
  if (booking.partsApproved || ['paid', 'cash_confirmed'].includes(booking.balancePaymentStatus)) throw new AppError('The final bill is already approved or settled and cannot be changed.', 409);
  const amount = Number(req.body.amount);
  const billUrl = String(req.body.billUrl || '').trim();
  if (!Number.isFinite(amount) || amount < 0 || amount > 1000000) throw new AppError('Enter a valid parts amount.', 400);
  if (!billUrl || !/^https:\/\//i.test(billUrl)) throw new AppError('A secure HTTPS parts bill/photo URL is required.', 400);
  booking.partsActualAmount = amount;
  booking.partsBillUrl = billUrl;
  booking.partsBillNote = String(req.body.note || '').slice(0, 1000);
  booking.partsApproved = false;
  booking.partsApprovedAt = undefined;
  booking.balanceAmount = amount;
  booking.balancePaymentStatus = amount > 0 ? 'pending' : 'paid';
  booking.partsCashConfirmedAt = undefined;
  pushTimeline(booking, 'parts_submitted', 'Provider submitted parts bill; awaiting customer approval');
  await booking.save();
  await Notification.create({ user: booking.customer, title: 'Parts bill needs approval', message: `Provider submitted a ₹${amount} parts bill for booking ${booking.bookingId}.`, type: 'booking' });
  res.json({ success: true, data: booking });
});

export const approvePartsBill = catchAsync(async (req, res) => {
  const booking = await Booking.findOne({ _id: req.params.id, customer: req.user._id });
  if (!booking) throw new AppError('Booking not found', 404);
  if (!['payu', 'cod'].includes(booking.paymentMethod)) throw new AppError('Unsupported payment method.', 400);
  if (booking.status !== 'in_progress' || booking.partsActualAmount == null || !booking.partsBillUrl) throw new AppError('No parts bill is awaiting approval.', 400);
  if (booking.partsApproved) throw new AppError('Parts bill already approved.', 400);
  booking.partsApproved = true;
  booking.partsApprovedAt = new Date();
  pushTimeline(booking, 'parts_approved', 'Customer approved the parts bill');
  await booking.save();
  res.json({ success: true, data: booking });
});

export const confirmCodPartsCash = catchAsync(async (req, res) => {
  const booking = await Booking.findOne({ _id: req.params.id, customer: req.user._id });
  if (!booking) throw new AppError('Booking not found', 404);
  if (booking.paymentMethod !== 'cod' || booking.status !== 'in_progress') throw new AppError('COD parts confirmation is not available for this booking.', 400);
  if (!booking.partsApproved || booking.partsActualAmount == null) throw new AppError('Approve the provider parts bill first.', 400);
  if (booking.partsCashConfirmedAt) throw new AppError('Cash payment already acknowledged.', 400);
  if (booking.paymentMethod !== 'cod') throw new AppError('Cash settlement is available only for COD bookings.', 400);
  booking.partsCashConfirmedAt = new Date();
  booking.balancePaymentStatus = 'cash_confirmed';
  pushTimeline(booking, 'parts_cash_confirmed', 'Customer acknowledged cash payment for approved final bill');
  await booking.save();
  res.json({ success: true, data: booking });
});


export const approveServiceCompletion = catchAsync(async (req, res) => {
  const booking = await Booking.findOne({ _id: req.params.id, customer: req.user._id });
  if (!booking) throw new AppError('Booking not found', 404);
  if (booking.status !== 'in_progress') throw new AppError('Service is not awaiting completion approval.', 400);
  if (!booking.partsBillUrl || booking.partsActualAmount == null) throw new AppError('Provider must submit the actual final work and parts bill first.', 400);
  if (booking.balanceAmount > 0 && !['paid', 'cash_confirmed'].includes(booking.balancePaymentStatus)) {
    throw new AppError('Please settle the final bill before approving completion.', 400);
  }
  booking.customerCompletionApprovedAt = new Date();
  pushTimeline(booking, 'customer_approved', 'Customer approved completed service');
  await booking.save();
  const provider = await Provider.findById(booking.provider);
  if (provider) await Notification.create({ user: provider.user, title: 'Completion approved', message: `Customer approved booking ${booking.bookingId} completion.`, type: 'booking' });
  res.json({ success: true, data: booking });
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
