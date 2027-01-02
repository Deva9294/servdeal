import User from '../models/User.js';
import Provider from '../models/Provider.js';
import Booking from '../models/Booking.js';
import Payment from '../models/Payment.js';
import Wallet from '../models/Wallet.js';
import ProviderProfile from '../models/ProviderProfile.js';
import { catchAsync } from '../utils/catchAsync.js';
import { AppError } from '../utils/AppError.js';

export const getDashboardStats = catchAsync(async (req, res) => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);

  const [activeUserGroups, totalBookings, payments, pendingBookings, pendingVerifications, monthlyPayments, failedPaymentsToday, recentBookings] =
    await Promise.all([
      User.aggregate([
        { $match: { deletedAt: null } },
        { $group: { _id: { role: '$role', isBlocked: '$isBlocked' }, count: { $sum: 1 } } },
      ]),
      Booking.countDocuments(),
      Payment.aggregate([{ $match: { status: 'paid' } }, { $group: { _id: null, total: { $sum: '$amount' } } }]),
      Booking.countDocuments({ status: 'pending' }),
      Provider.countDocuments({ verificationStatus: 'pending_verification' }),
      Payment.aggregate([{ $match: { status: 'paid', updatedAt: { $gte: monthStart } } }, { $group: { _id: null, total: { $sum: '$amount' } } }]),
      Payment.countDocuments({ status: 'failed', updatedAt: { $gte: today } }),
      Booking.find().populate('service', 'name').populate('customer', 'name avatar').sort('-createdAt').limit(5).lean(),
    ]);

  const roleCounts = Object.fromEntries(
    ['customer', 'provider', 'worker', 'employee', 'employer', 'admin', 'superadmin']
      .map((role) => [role, activeUserGroups
        .filter((group) => group._id.role === role)
        .reduce((sum, group) => sum + group.count, 0)]),
  );
  const totalUsers = Object.values(roleCounts).reduce((sum, count) => sum + count, 0);
  const totalProviders = roleCounts.provider;
  const blockedUsers = activeUserGroups
    .filter((group) => group._id.isBlocked)
    .reduce((sum, group) => sum + group.count, 0);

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
        customers: roleCounts.customer,
        providers: roleCounts.provider,
        workers: roleCounts.worker,
        employees: roleCounts.employee,
        employers: roleCounts.employer,
        admins: roleCounts.admin,
        superadmins: roleCounts.superadmin,
        blocked: blockedUsers,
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
  const users = await User.find({ deletedAt: null }).select('-password -otp -otpExpires -refreshToken').sort('-createdAt').limit(200);
  res.json({ success: true, data: users });
});

export const getUserProfile = catchAsync(async (req, res) => {
  const user = await User.findOne({ _id: req.params.id, deletedAt: null })
    .select('-password -otp -otpExpires -refreshToken -fcmToken -googleId')
    .lean();
  if (!user) throw new AppError('User not found.', 404);

  const [provider, providerProfile] = await Promise.all([
    Provider.findOne({ user: user._id }).populate('services', 'name category').lean(),
    ProviderProfile.findOne({ user: user._id }).populate('skills.category', 'name').lean(),
  ]);

  // This endpoint is protected by admin/superadmin middleware. Never expose
  // authentication secrets or tokens; KYC and banking data remain admin-only.
  res.json({ success: true, data: { user, provider, providerProfile } });
});

export const deleteUser = catchAsync(async (req, res) => {
  const user = await User.findById(req.params.id).select('+password');
  if (!user || user.deletedAt) throw new AppError('User not found.', 404);
  if (String(user._id) === String(req.user._id)) throw new AppError('You cannot delete your own admin account.', 400);
  if (['admin', 'superadmin'].includes(user.role)) {
    throw new AppError('Admin and superadmin accounts cannot be deleted from user management.', 403);
  }

  const activeBooking = await Booking.exists({
    $or: [{ customer: user._id }],
    status: { $in: ['pending', 'upcoming', 'on_the_way', 'arrived', 'in_progress'] },
  });
  if (activeBooking) throw new AppError('This user has active bookings. Complete or cancel them before deleting the account.', 409);

  const wallet = await Wallet.findOne({ user: user._id }).select('balance pendingBalance');
  const availableBalance = Math.max(Number(user.walletBalance || 0), Number(wallet?.balance || 0));
  if (availableBalance > 0.009 || Number(wallet?.pendingBalance || 0) > 0.009) {
    throw new AppError('This user has a wallet or pending balance. Settle/refund it before deleting the account.', 409);
  }

  const pendingPayment = await Payment.exists({ user: user._id, status: 'created' });
  if (pendingPayment) throw new AppError('This user has a pending payment. Resolve it before deleting the account.', 409);

  // Retain booking/payment/audit references, but anonymize the login identity and
  // remove provider KYC/bank data so historical financial records remain intact.
  user.name = 'Deleted User';
  user.email = `deleted-${user._id}@deleted.servdeal.invalid`;
  user.phone = `deleted-${user._id}`;
  user.avatar = '';
  user.googleId = undefined;
  user.password = undefined;
  user.refreshToken = undefined;
  user.otp = undefined;
  user.otpExpires = undefined;
  user.addresses = [];
  user.location = undefined;
  user.fcmToken = undefined;
  user.isBlocked = true;
  user.deletedAt = new Date();
  user.deletedBy = req.user._id;
  await user.save();

  if (user.role === 'provider') {
    await Provider.updateOne({ user: user._id }, {
      $set: {
        isOnline: false,
        verificationStatus: 'suspended',
        fullName: 'Deleted Provider',
        shopName: 'Inactive provider',
        phone: '',
        profilePicture: '',
        shopPhoto: '',
        kycDocuments: [],
        bankDetails: {},
      },
    });
    await ProviderProfile.deleteOne({ user: user._id });
  }

  res.json({ success: true, message: 'User account deleted and personal login details anonymized. Financial and booking history has been retained.' });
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
  if (status === 'verified') provider.verifiedAt = new Date();
  await provider.save();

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
  res.json({ success: true, data: providers });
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
