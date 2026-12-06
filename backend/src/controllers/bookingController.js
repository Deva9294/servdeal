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

  const service = mongoose.Types.ObjectId.isValid(serviceId) ? await Service.findById(serviceId) : await Service.findOne({ slug: serviceId });
  if (!service || !service.isActive) throw new AppError('Active service not found.', 404);
  const provider = await Provider.findById(providerId);
  if (!provider || provider.verificationStatus !== 'verified' || !provider.isOnline) throw new AppError('Selected provider is not verified and online.', 400);
  const providesService = (provider.categories || []).includes(service.slug)
    || (provider.services || []).some((id) => String(id) === String(service._id));
  if (!providesService) throw new AppError('This provider does not offer the selected service.', 400);
  if (!provider.currentLocation?.coordinates || provider.currentLocation.coordinates.length !== 2 || !provider.currentLocation.coordinates.every(Number.isFinite) || (provider.currentLocation.coordinates[0] === 0 && provider.currentLocation.coordinates[1] === 0)) throw new AppError('Provider service location is unavailable. Ask the provider to save a valid shop GPS location.', 400);

  const [providerLng, providerLat] = provider.currentLocation.coordinates;
  const km = distanceKm({ lat: customerLat, lng: customerLng }, { lat: providerLat, lng: providerLng });
  const providerRadiusKm = Number(provider.serviceRadiusKm) || 20;
  const allowedKm = Math.min(20, Math.max(1, providerRadiusKm));
  if (km > allowedKm) throw new AppError(`Provider is outside the allowed ${allowedKm} km service radius.`, 400);

  const travelCharge = Math.round(km * Number(provider.travelRatePerKm || 0) * 100) / 100;
  const labourCharge = Number(provider.labourCharge || 0);
  const partsEstimate = Math.max(0, Number(service.basePrice || 0));
  const advanceAmount = Math.round((travelCharge + labourCharge + (paymentMethod === 'payu' ? partsEstimate : 0)) * 100) / 100;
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
    pricingBreakdown: { travel: travelCharge, labour: labourCharge, estimatedParts: partsEstimate, partsPaymentMode: paymentMethod === 'cod' ? 'cash_after_work' : 'online' },
    paymentMethod, status: 'pending', paymentStatus: 'pending', advancePaymentStatus: 'pending', finalPaymentStatus: 'pending',
    timeline: [{ status: 'pending', note: 'Awaiting online advance payment before provider dispatch' }],
  });

  // Never notify or expose the request to a provider until PayU confirms the advance.
  const { payu } = await createPayuOrderForBooking(booking, req.user);
  return res.status(201).json({ success: true, data: booking, requiresPayment: true, advanceAmount, pricing: booking.pricingBreakdown, payu });
});


export const getMyBookings = catchAsync(async (req, res) => {
  const filter = { customer: req.user._id };
  if (req.query.status && req.query.status !== 'all') {
    const statusGroups = { ongoing: ['on_the_way', 'arrived', 'in_progress'], completed: ['completed', 'paid'] };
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
    .populate({ path: 'provider', select: 'fullName shopName currentLocation profilePicture phone' });
  if (!booking) throw new AppError('Booking not found', 404);

  const isCustomer = String(booking.customer) === String(req.user._id);
  if (!isCustomer && !['admin', 'superadmin'].includes(req.user.role)) {
    throw new AppError('Not authorized', 403);
  }

  if (!['upcoming', 'on_the_way', 'arrived', 'in_progress'].includes(booking.status)) {
    throw new AppError('Live tracking is available only when provider is assigned or en route.', 400);
  }

  const locationUpdatedAt = booking.providerLocation?.updatedAt ? new Date(booking.providerLocation.updatedAt) : null;
  const locationAgeMs = locationUpdatedAt ? Date.now() - locationUpdatedAt.getTime() : null;
  const locationFresh = locationAgeMs != null && locationAgeMs >= 0 && locationAgeMs <= 90_000;

  res.json({
    success: true,
    data: {
      bookingId: booking.bookingId,
      status: booking.status,
      providerLocation: booking.providerLocation,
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
  const filter = { provider: provider._id, paymentStatus: 'paid' };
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
  const [providerLng, providerLat] = provider.currentLocation?.coordinates || [];
  if (Number.isFinite(providerLat) && Number.isFinite(providerLng)) {
    booking.providerLocation = { lat: providerLat, lng: providerLng, updatedAt: provider.locationUpdatedAt || new Date() };
    const customerLat = Number(booking.address?.lat), customerLng = Number(booking.address?.lng);
    if (Number.isFinite(customerLat) && Number.isFinite(customerLng)) booking.etaMinutes = Math.max(1, Math.ceil((distanceKm({ lat: providerLat, lng: providerLng }, { lat: customerLat, lng: customerLng }) / 25) * 60));
  }
  pushTimeline(booking, 'upcoming', 'Provider accepted the booking');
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

  const booking = await Booking.findOne({ _id: req.params.id, provider: provider._id });
  if (!booking) throw new AppError('Booking not found', 404);
  if (booking.status !== 'pending') throw new AppError('Booking already responded', 400);
  if (booking.paymentStatus !== 'paid') throw new AppError('Customer advance payment is not confirmed.', 400);

  booking.status = 'cancelled';
  pushTimeline(booking, 'cancelled', 'Provider declined the booking');
  await booking.save();

  provider.cancelledJobs = Number(provider.cancelledJobs || 0) + 1;
  await provider.save();
  await Notification.create({
    user: booking.customer,
    title: 'Booking Declined',
    message: `Your booking ${booking.bookingId} was declined by the provider. Please choose another available provider or contact support.`,
    type: 'booking',
  });

  const io = req.app.get('io');
  const rejectedPayload = { bookingId: booking._id, status: 'cancelled' };
  io?.to(`user:${booking.customer}`).emit('booking:rejected', rejectedPayload);
  io?.to(`booking:${booking._id}`).emit('booking:rejected', rejectedPayload);

  res.json({ success: true, data: booking });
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
  booking.etaMinutes = 0;
  pushTimeline(booking, 'arrived', 'Provider has arrived at the service location');
  await booking.save();
  const io = req.app.get('io');
  const payload = { bookingId: booking._id, status: 'arrived' };
  io?.to(`user:${booking.customer}`).emit('booking:arrived', payload);
  io?.to(`booking:${booking._id}`).emit('booking:arrived', payload);
  res.json({ success: true, data: booking });
});

export const startWork = catchAsync(async (req, res) => {
  const provider = await Provider.findOne({ user: req.user._id });
  if (!provider) throw new AppError('Provider not found', 404);
  const booking = await Booking.findOne({ _id: req.params.id, provider: provider._id, status: 'arrived' });
  if (!booking) throw new AppError('Provider must mark arrival before starting work', 400);
  booking.status = 'in_progress';
  pushTimeline(booking, 'in_progress', 'Service work started');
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

  const booking = await Booking.findOne({ _id: req.params.id, provider: provider._id, status: { $in: ['on_the_way', 'arrived', 'in_progress'] } });
  if (!booking) throw new AppError('Active booking not found', 404);

  const customerLat = Number(booking.address?.lat);
  const customerLng = Number(booking.address?.lng);
  const remainingKm = Number.isFinite(customerLat) && Number.isFinite(customerLng)
    ? distanceKm({ lat, lng }, { lat: customerLat, lng: customerLng }) : null;
  booking.providerLocation = { lat, lng, updatedAt: new Date() };
  if (booking.status === 'arrived' || booking.status === 'in_progress') booking.etaMinutes = 0;
  else if (remainingKm != null) booking.etaMinutes = Math.max(1, Math.ceil((remainingKm / 25) * 60));
  await provider.updateOne({
    currentLocation: { type: 'Point', coordinates: [lng, lat] },
    locationUpdatedAt: new Date(),
  });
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

export const completeJob = catchAsync(async (req, res) => {
  const provider = await Provider.findOne({ user: req.user._id });
  if (!provider) throw new AppError('Provider not found', 404);

  const booking = await Booking.findOne({ _id: req.params.id, provider: provider._id });
  if (!booking) throw new AppError('Booking not found', 404);
  if (booking.status !== 'in_progress') throw new AppError('Job not in progress', 400);

  const workPhotos = (booking.workPhotos || []).filter((url) => typeof url === 'string' && /^https:\/\//i.test(url)).slice(0, 10);
  if (!workPhotos.length) throw new AppError('Upload at least one work completion photo before completing the job.', 400);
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
  const advance = Number(booking.advanceAmount || 0);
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
  const bookings = await Booking.find()
    .populate('service', 'name')
    .populate('customer', 'name')
    .populate({ path: 'provider', select: 'fullName shopName' })
    .sort('-createdAt')
    .limit(100);
  res.json({ success: true, data: bookings });
});
