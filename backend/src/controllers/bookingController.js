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
    paymentMethod, status: 'pending', paymentStatus: 'pending',
    timeline: [{ status: 'pending', note: 'Awaiting online advance payment before provider dispatch' }],
  });

  // Never notify or expose the request to a provider until PayU confirms the advance.
  const { payu } = await createPayuOrderForBooking(booking, req.user);
  return res.status(201).json({ success: true, data: booking, requiresPayment: true, advanceAmount, pricing: booking.pricingBreakdown, payu });
});

