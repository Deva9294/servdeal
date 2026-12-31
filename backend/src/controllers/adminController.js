import mongoose from 'mongoose';
import User from '../models/User.js';
import Provider from '../models/Provider.js';
import ProviderProfile from '../models/ProviderProfile.js';
import Booking from '../models/Booking.js';
import Payment from '../models/Payment.js';
import City from '../models/City.js';
import { cloudinary } from '../config/cloudinary.js';
import { catchAsync } from '../utils/catchAsync.js';
import { AppError } from '../utils/AppError.js';

export const getDashboardStats = catchAsync(async (req, res) => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);

  const [totalUsers, totalProviders, totalBookings, payments, pendingBookings, pendingVerifications, monthlyPayments, failedPaymentsToday, recentBookings] =
    await Promise.all([
      User.countDocuments({ role: { $in: ['customer', 'provider'] } }),
      User.countDocuments({ role: 'provider' }),
      Booking.countDocuments(),
      Payment.aggregate([{ $match: { status: 'paid' } }, { $group: { _id: null, total: { $sum: '$amount' } } }]),
      Booking.countDocuments({ status: 'pending' }),
      Provider.countDocuments({ verificationStatus: 'pending_verification' }),
      Payment.aggregate([{ $match: { status: 'paid', updatedAt: { $gte: monthStart } } }, { $group: { _id: null, total: { $sum: '$amount' } } }]),
      Payment.countDocuments({ status: 'failed', updatedAt: { $gte: today } }),
      Booking.find().populate('service', 'name').populate('customer', 'name avatar').sort('-createdAt').limit(5).lean(),
    ]);

  const completed = await Booking.countDocuments({ status: { $in: ['completed', 'paid'] } });
  const cancelled = await Booking.countDocuments({ status: 'cancelled' });

  const monthlyBookings = await Booking.aggregate([
    { $match: { createdAt: { $gte: monthStart } } },
    { $group: { _id: { $dayOfMonth: '$createdAt' }, count: { $sum: 1 } } },
    { $sort: { _id: 1 } },
  ]);

  const topProviders = await Provider.find({ verificationStatus: 'verified' })
    .populate('user', 'name avatar')
    .sort('-completedJobs')
    .limit(5);

  res.json({
    success: true,
    data: {
      totalUsers,
      totalProviders,
      totalBookings,
      totalEarnings: payments[0]?.total || 0,
      monthlyRevenue: monthlyPayments[0]?.total || 0,
      failedPaymentsToday,
      recentBookings,
      pendingBookings,
      pendingVerifications,
      completed,
      cancelled,
      monthlyBookings,
      topProviders,
      userStats: {
        customers: await User.countDocuments({ role: 'customer', isBlocked: false }),
        providers: totalProviders,
        blocked: await User.countDocuments({ isBlocked: true }),
      },
      bookingStats: {
        completed: await Booking.countDocuments({ status: { $in: ['completed', 'paid'] } }),
        pending: await Booking.countDocuments({ status: 'pending' }),
        upcoming: await Booking.countDocuments({ status: 'upcoming' }),
        inProgress: await Booking.countDocuments({ status: 'in_progress' }),
        cancelled: await Booking.countDocuments({ status: 'cancelled' }),
      },
    },
  });
});

export const getUsers = catchAsync(async (req, res) => {
  const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 25));
  const search = String(req.query.search || '').trim().slice(0, 100);
  const role = String(req.query.role || '').trim();
  const filter = {};
  if (role && ['customer', 'provider', 'worker', 'employer', 'employee', 'admin', 'superadmin'].includes(role)) {
    filter.role = role;
  }
  if (search) {
    const escaped = [...search].map((char) => '.^$*+?()[]{}|\\'.includes(char) ? '\\' + char : char).join('');
    const matcher = new RegExp(escaped, 'i');
    filter.$or = [{ name: matcher }, { email: matcher }, { phone: matcher }, { city: matcher }];
  }
  const [users, total] = await Promise.all([
    User.find(filter).select('-password -otp -otpExpires -refreshToken').sort('-createdAt')
      .skip((page - 1) * limit).limit(limit).lean(),
    User.countDocuments(filter),
  ]);
  res.json({ success: true, data: users, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
});

export const updateUser = catchAsync(async (req, res) => {
  const allowedFields = ['name', 'phone', 'isBlocked'];
  const update = {};

  for (const field of allowedFields) {
    if (req.body[field] !== undefined) update[field] = req.body[field];
  }

  // Role changes are restricted to superadmins; never allow privilege escalation to superadmin.
  if (req.body.role !== undefined) {
    if (req.user.role !== 'superadmin') {
      throw new AppError('Only a superadmin can change user roles.', 403);
    }
    if (!['customer', 'provider', 'admin'].includes(req.body.role)) {
      throw new AppError('Invalid user role.', 400);
    }
    update.role = req.body.role;
  }

  if (Object.keys(update).length === 0) {
    throw new AppError('No permitted user fields were provided.', 400);
  }

  const user = await User.findByIdAndUpdate(req.params.id, { $set: update }, {
    returnDocument: 'after',
    runValidators: true,
  }).select('-password -otp -otpExpires -refreshToken');

  if (!user) throw new AppError('User not found.', 404);
  res.json({ success: true, data: user });
});

export const getPendingVerifications = catchAsync(async (req, res) => {
  const providers = await Provider.find({ verificationStatus: 'pending_verification' })
    .populate('user', 'name email phone avatar')
    .sort('-createdAt');
  res.json({ success: true, count: providers.length, data: providers });
});

export const verifyProvider = catchAsync(async (req, res) => {
  const { status, reason } = req.body; // status: 'verified' | 'rejected'
  if (!['verified', 'rejected'].includes(status)) {
    throw new AppError("Status must be 'verified' or 'rejected'", 400);
  }
  if (status === 'rejected' && (!reason || reason.trim().length < 5)) {
    throw new AppError('Rejection reason is required (min 5 chars).', 400);
  }

  const provider = await Provider.findById(req.params.id);
  if (!provider) throw new AppError('Provider not found', 404);

  provider.verificationStatus = status;
  provider.rejectionReason = status === 'rejected' ? reason : '';
  provider.kycDocuments = (provider.kycDocuments || []).map((document) => {
    document.status = status === 'verified' ? 'approved' : 'rejected';
    return document;
  });
  if (status === 'verified') provider.verifiedAt = new Date();
  else provider.isOnline = false;
  await provider.save();

  // Keep the provider's legacy profile dashboard and its KYC checklist in sync
  // with the canonical Provider record used by discovery and booking.
  const providerProfile = await ProviderProfile.findOne({ user: provider.user });
  if (providerProfile) {
    providerProfile.overallStatus = status === 'verified' ? 'approved' : 'rejected';
    providerProfile.kycStatus = status === 'verified' ? 'verified' : 'rejected';
    providerProfile.rejectionReason = status === 'rejected' ? reason : '';
    if (status === 'rejected') providerProfile.isAvailable = false;
    const verified = status === 'verified';
    for (const field of ['aadhaarDoc', 'panDoc', 'drivingLicenseDoc', 'udyamDoc', 'shopLicenseDoc']) {
      if (providerProfile[field]) providerProfile[field].verified = verified;
    }
    for (const skill of providerProfile.skills || []) {
      for (const certificate of skill.certificates || []) certificate.verified = verified;
    }
    await providerProfile.save();
  }

  res.json({
    success: true,
    message: `Provider ${status === 'verified' ? 'approved' : 'rejected'}.`,
    data: provider,
  });
});

export const getProviders = catchAsync(async (req, res) => {
  const providers = await Provider.find()
    .populate('user', 'name email phone avatar')
    .sort('-createdAt');
  const userIds = providers.map((provider) => provider.user?._id).filter(Boolean);
  const profiles = await ProviderProfile.find({ user: { $in: userIds } }).lean();
  const profileByUser = new Map(profiles.map((profile) => [String(profile.user), profile]));

  const signDocument = (document) => {
    if (!document?.url) return null;
    let url = document.url;
    if (document.deliveryType === 'authenticated' && document.publicId && document.resourceType && document.format) {
      url = cloudinary.utils.private_download_url(document.publicId, document.format, {
        resource_type: document.resourceType,
        type: 'authenticated',
        expires_at: Math.floor(Date.now() / 1000) + 60 * 60,
      });
    }
    return url;
  };

  const data = providers.map((provider) => {
    const profile = profileByUser.get(String(provider.user?._id));
    if (!profile) return provider.toObject();
    const documents = [];
    const fields = [
      ['aadhaar', profile.aadhaarDoc],
      ['pan', profile.panDoc],
      ['driving_license', profile.drivingLicenseDoc],
      ['udyam', profile.udyamDoc],
      ['shop_license', profile.shopLicenseDoc],
    ];
    for (const [type, document] of fields) {
      const url = signDocument(document);
      if (url) documents.push({ type, url, status: document.verified ? 'approved' : 'pending', uploadedAt: document.uploadedAt });
    }
    for (const skill of profile.skills || []) {
      for (const certificate of skill.certificates || []) {
        const url = signDocument(certificate);
        if (url) documents.push({ type: 'skill_certificate', url, status: certificate.verified ? 'approved' : 'pending', uploadedAt: certificate.uploadedAt });
      }
    }
    return { ...provider.toObject(), kycDocuments: documents };
  });
  res.json({ success: true, data });
});

export const getCustomerRetentionAnalytics = catchAsync(async (req, res) => {
  const now = new Date();
  const thirtyDaysAgo = new Date(now - 30 * 24 * 60 * 60 * 1000);
  const sixtyDaysAgo = new Date(now - 60 * 24 * 60 * 60 * 1000);
  const ninetyDaysAgo = new Date(now - 90 * 24 * 60 * 60 * 1000);

  const totalCustomers = await User.countDocuments({ role: 'customer' });

  // Repeat customers (more than 1 booking)
  const repeatCustomersAgg = await Booking.aggregate([
    { $match: { status: { $in: ['completed', 'paid'] } } },
    { $group: { _id: '$customer', bookingCount: { $sum: 1 } } },
    { $match: { bookingCount: { $gt: 1 } } },
    { $count: 'count' },
  ]);
  const repeatCustomers = repeatCustomersAgg[0]?.count || 0;

  // Active in last 30 days
  const active30d = await Booking.distinct('customer', { createdAt: { $gte: thirtyDaysAgo }, status: { $in: ['completed', 'confirmed', 'paid'] } });
  // Active in last 30-60 days
  const active60d = await Booking.distinct('customer', {
    createdAt: { $gte: sixtyDaysAgo, $lt: thirtyDaysAgo },
    status: { $in: ['completed', 'confirmed', 'paid'] },
  });
  // Active in last 60-90 days
  const active90d = await Booking.distinct('customer', {
    createdAt: { $gte: ninetyDaysAgo, $lt: sixtyDaysAgo },
    status: { $in: ['completed', 'confirmed', 'paid'] },
  });

  // Churned = active 60-90 days ago but NOT active in last 30 days
  const churnedCustomers = active90d.filter((id) => !active30d.some((a) => String(a) === String(id)));
  const churnRate = active90d.length > 0 ? Math.round((churnedCustomers.length / active90d.length) * 100) : 0;

  // Monthly retention trend
  const monthlyRetention = [];
  for (let i = 5; i >= 0; i--) {
    const monthStart = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const monthEnd = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);
    const monthCustomers = await Booking.distinct('customer', {
      createdAt: { $gte: monthStart, $lt: monthEnd },
      status: { $in: ['completed', 'confirmed', 'paid'] },
    });
    const monthRepeaters = await Booking.aggregate([
      { $match: { customer: { $in: monthCustomers }, status: { $in: ['completed', 'confirmed', 'paid'] } } },
      { $group: { _id: '$customer', count: { $sum: 1 } } },
      { $match: { count: { $gt: 1 } } },
      { $count: 'count' },
    ]);
    monthlyRetention.push({
      month: monthStart.toLocaleString('en-IN', { month: 'short', year: 'numeric' }),
      totalCustomers: monthCustomers.length,
      repeatCustomers: monthRepeaters[0]?.count || 0,
      retentionRate: monthCustomers.length > 0 ? Math.round(((monthRepeaters[0]?.count || 0) / monthCustomers.length) * 100) : 0,
    });
  }

  // Average bookings per customer
  const avgBookingsAgg = await Booking.aggregate([
    { $match: { status: { $in: ['completed', 'confirmed', 'paid'] } } },
    { $group: { _id: '$customer', count: { $sum: 1 } } },
    { $group: { _id: null, avg: { $avg: '$count' } } },
  ]);
  const avgBookingsPerCustomer = Math.round((avgBookingsAgg[0]?.avg || 0) * 100) / 100;

  // Lifetime value (total spent per customer)
  const ltvAgg = await Booking.aggregate([
    { $match: { paymentStatus: 'paid' } },
    { $group: { _id: '$customer', total: { $sum: '$amount' } } },
    { $group: { _id: null, avg: { $avg: '$total' } } },
  ]);
  const avgLifetimeValue = Math.round((ltvAgg[0]?.avg || 0) * 100) / 100;

  res.json({
    success: true,
    data: {
      totalCustomers,
      repeatCustomers,
      repeatRate: totalCustomers > 0 ? Math.round((repeatCustomers / totalCustomers) * 100) : 0,
      active30Days: active30d.length,
      churnRate,
      avgBookingsPerCustomer,
      avgLifetimeValue,
      monthlyRetention,
    },
  });
});


// Permanent shop GPS review queue. Moving GPS is never used here.
export const getPendingShopLocationReviews = catchAsync(async (req, res) => {
  const providers = await Provider.find({
    $or: [
      { shopLocationVerificationStatus: 'pending' },
      { 'shopLocationChangeRequest.status': 'pending' },
    ],
  }).populate('user', 'name email phone avatar').sort('-updatedAt').lean();

  const data = providers.map((provider) => ({
    ...provider,
    shopCoordinates: provider.currentLocation?.coordinates || [],
    requestedCoordinates: provider.shopLocationChangeRequest?.coordinates || null,
  }));
  res.json({ success: true, count: data.length, data });
});

export const reviewShopLocation = catchAsync(async (req, res) => {
  const { decision, reason } = req.body;
  if (!['approved', 'rejected'].includes(decision)) {
    throw new AppError("Decision must be 'approved' or 'rejected'.", 400);
  }
  if (decision === 'rejected' && (!reason || String(reason).trim().length < 5)) {
    throw new AppError('A rejection reason of at least 5 characters is required.', 400);
  }

  const provider = await Provider.findById(req.params.id);
  if (!provider) throw new AppError('Provider not found.', 404);

  const request = provider.shopLocationChangeRequest;
  const hasPendingChange = request?.status === 'pending'
    && Array.isArray(request.coordinates) && request.coordinates.length === 2;
  const hasPendingInitialPin = provider.shopLocationVerificationStatus === 'pending'
    && !hasPendingChange;

  if (!hasPendingChange && !hasPendingInitialPin) {
    throw new AppError('No pending shop location review exists for this provider.', 409);
  }

  if (decision === 'approved') {
    const coordinates = hasPendingChange ? request.coordinates : provider.currentLocation?.coordinates;
    const [lng, lat] = coordinates || [];
    if (!Number.isFinite(Number(lng)) || !Number.isFinite(Number(lat))
      || Number(lng) < -180 || Number(lng) > 180 || Number(lat) < -90 || Number(lat) > 90
      || (Number(lng) === 0 && Number(lat) === 0)) {
      throw new AppError('A valid non-zero shop GPS pin is required before approval.', 400);
    }
    if (hasPendingChange) {
      provider.currentLocation = { type: 'Point', coordinates: [Number(lng), Number(lat)] };
      provider.locationUpdatedAt = new Date();
      request.status = 'approved';
      request.reason = '';
      provider.shopLocationChangeRequest = request;
    }
    provider.shopLocationVerificationStatus = 'verified';
    provider.shopLocationVerifiedAt = new Date();
  } else if (hasPendingChange) {
    request.status = 'rejected';
    request.reason = String(reason).trim();
    provider.shopLocationChangeRequest = request;
    // Keep the previously approved shop pin and its verification intact.
  } else {
    provider.shopLocationVerificationStatus = 'rejected';
    provider.shopLocationVerifiedAt = undefined;
    provider.isOnline = false;
    provider.shopLocationChangeRequest = {
      ...(request?.toObject?.() || request || {}),
      status: 'rejected',
      reason: String(reason).trim(),
    };
  }

  await provider.save();
  if (decision === 'approved') {
    const [lng, lat] = provider.currentLocation.coordinates;
    await ProviderProfile.findOneAndUpdate(
      { user: provider.user },
      { $set: { shopLocation: { lat, lng } } },
      { runValidators: true }
    );
  }
  res.json({
    success: true,
    message: decision === 'approved' ? 'Shop location approved.' : 'Shop location request rejected.',
    data: {
      providerId: provider._id,
      shopLocationVerificationStatus: provider.shopLocationVerificationStatus,
      shopLocationVerifiedAt: provider.shopLocationVerifiedAt,
      currentLocation: provider.currentLocation,
      shopLocationChangeRequest: provider.shopLocationChangeRequest,
    },
  });
});


// City-wise operations overview. Booking city is taken from the service address;
// customer and provider city totals are reported separately to avoid mixing populations.
export const getCityAnalytics = catchAsync(async (req, res) => {
  const now = new Date();
  const to = req.query.to ? new Date(req.query.to) : now;
    if (req.query.to && /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.to))) to.setUTCHours(23, 59, 59, 999);
  const from = req.query.from ? new Date(req.query.from) : new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || from > to) {
    throw new AppError('A valid date range is required.', 400);
  }
  if (to.getTime() - from.getTime() > 366 * 24 * 60 * 60 * 1000) {
    throw new AppError('Date range cannot exceed 366 days.', 400);
  }

  const [bookingCities, customerCities, providerCities] = await Promise.all([
    Booking.aggregate([
      { $match: { createdAt: { $gte: from, $lte: to }, deletedAt: null } },
      { $lookup: { from: 'users', localField: 'customer', foreignField: '_id', as: 'customerDoc' } },
      { $lookup: { from: 'providers', localField: 'provider', foreignField: '_id', as: 'providerDoc' } },
      { $addFields: {
        cityValue: {
          $ifNull: [
            { $cond: [{ $ne: [{ $trim: { input: { $ifNull: ['$address.city', ''] } } }, ''] }, { $trim: { input: '$address.city' } }, null] },
            { $ifNull: [
              { $cond: [
                { $ne: [{ $trim: { input: { $ifNull: [{ $arrayElemAt: ['$customerDoc.city', 0] }, ''] } } }, ''] },
                { $trim: { input: { $arrayElemAt: ['$customerDoc.city', 0] } } },
                { $ifNull: [
                  { $cond: [{ $ne: [{ $trim: { input: { $ifNull: [{ $arrayElemAt: ['$providerDoc.shopAddress.city', 0] }, ''] } } }, ''] }, { $arrayElemAt: ['$providerDoc.shopAddress.city', 0] }, null] },
                  { $arrayElemAt: ['$providerDoc.city', 0] },
                ] },
              ] },
            ] },
          ],
        },
      } },
      { $addFields: { cityKey: { $toLower: { $trim: { input: { $ifNull: ['$cityValue', 'Unknown'] } } } } } },
      { $group: {
        _id: '$cityKey',
        city: { $first: { $cond: [{ $eq: ['$cityKey', 'unknown'] }, 'Unknown', '$cityValue'] } },
        bookings: { $sum: 1 },
        completed: { $sum: { $cond: [{ $in: ['$status', ['completed', 'paid']] }, 1, 0] } },
        cancelled: { $sum: { $cond: [{ $eq: ['$status', 'cancelled'] }, 1, 0] } },
        pending: { $sum: { $cond: [{ $eq: ['$status', 'pending'] }, 1, 0] } },
      } },
      { $sort: { bookings: -1, city: 1 } },
      { $limit: 100 },
    ]),
    User.aggregate([
      { $match: { role: 'customer', isBlocked: false } },
      { $addFields: { cityValue: {
        $cond: [
          { $ne: [{ $trim: { input: { $ifNull: ['$city', ''] } } }, ''] },
          { $trim: { input: '$city' } },
          { $ifNull: [{ $arrayElemAt: ['$addresses.city', 0] }, 'Unknown'] },
        ],
      } } },
      { $addFields: { cityKey: { $toLower: { $trim: { input: { $ifNull: ['$cityValue', 'Unknown'] } } } } } },
      { $group: { _id: '$cityKey', customers: { $sum: 1 }, city: { $first: '$cityValue' } } },
      { $sort: { customers: -1 } }, { $limit: 100 },
    ]),
    Provider.aggregate([
      { $lookup: { from: 'users', localField: 'user', foreignField: '_id', as: 'userDoc' } },
      { $addFields: { cityValue: {
        $cond: [
          { $ne: [{ $trim: { input: { $ifNull: ['$shopAddress.city', ''] } } }, ''] },
          { $trim: { input: '$shopAddress.city' } },
          { $cond: [
            { $ne: [{ $trim: { input: { $ifNull: ['$city', ''] } } }, ''] },
            { $trim: { input: '$city' } },
            { $ifNull: [{ $arrayElemAt: ['$userDoc.city', 0] }, 'Unknown'] },
          ] },
        ],
      } } },
      { $addFields: { cityKey: { $toLower: { $trim: { input: { $ifNull: ['$cityValue', 'Unknown'] } } } } } },
      { $group: {
        _id: '$cityKey',
        city: { $first: '$cityValue' },
        providers: { $sum: 1 },
        verified: { $sum: { $cond: [{ $eq: ['$verificationStatus', 'verified'] }, 1, 0] } },
        online: { $sum: { $cond: [{ $and: [{ $eq: ['$isOnline', true] }, { $eq: ['$verificationStatus', 'verified'] }] }, 1, 0] } },
      } },
      { $sort: { providers: -1 } }, { $limit: 100 },
    ]),
  ]);

  res.json({ success: true, data: {
    range: { from, to },
    bookingCities,
    customerCities,
    providerCities,
    totals: {
      bookings: bookingCities.reduce((sum, row) => sum + row.bookings, 0),
      customers: customerCities.reduce((sum, row) => sum + row.customers, 0),
      providers: providerCities.reduce((sum, row) => sum + row.providers, 0),
      verifiedProviders: providerCities.reduce((sum, row) => sum + row.verified, 0),
      onlineProviders: providerCities.reduce((sum, row) => sum + row.online, 0),
    },
  } });
});


export const getAdminCities = catchAsync(async (req, res) => {
  const cities = await City.find().sort({ state: 1, name: 1 }).lean();
  res.json({ success: true, data: cities });
});

export const createAdminCity = catchAsync(async (req, res) => {
  const name = String(req.body?.name || '').trim().slice(0, 100);
  const state = String(req.body?.state || '').trim().slice(0, 100);
  if (!name || !state) throw new AppError('City name and state are required.', 400);
  const slug = `${name}-${state}`.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  if (!slug) throw new AppError('City name must contain English letters or numbers to create its slug.', 400);
  const existing = await City.findOne({ slug });
  if (existing) throw new AppError('This city is already registered.', 409);
  const city = await City.create({ name, state, slug, isActive: true });
  res.status(201).json({ success: true, data: city });
});

export const updateAdminCity = catchAsync(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw new AppError('Invalid city ID.', 400);
  const existing = await City.findById(req.params.id);
  if (!existing) throw new AppError('City not found.', 404);
  const name = req.body?.name === undefined ? existing.name : String(req.body.name).trim().slice(0, 100);
  const state = req.body?.state === undefined ? existing.state : String(req.body.state).trim().slice(0, 100);
  if (!name || !state) throw new AppError('City name and state cannot be empty.', 400);
  if (req.body?.isActive !== undefined && typeof req.body.isActive !== 'boolean') {
    throw new AppError('isActive must be true or false.', 400);
  }
  const slug = `${name}-${state}`.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  try {
    existing.name = name;
    existing.state = state;
    existing.slug = slug;
    if (req.body?.isActive !== undefined) existing.isActive = req.body.isActive;
    await existing.save();
    res.json({ success: true, data: existing });
  } catch (error) {
    if (error?.code === 11000) throw new AppError('A city with this name and state already exists.', 409);
    throw error;
  }
});
