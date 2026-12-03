import ProviderProfile from '../models/ProviderProfile.js';
import Provider from '../models/Provider.js';
import Service from '../models/Service.js';
import User from '../models/User.js';
import Notification from '../models/Notification.js';
import { AppError } from '../utils/AppError.js';
import { catchAsync } from '../utils/catchAsync.js';
import { uploadToCloudinary } from '../utils/cloudinaryUpload.js';
import { cloudinary } from '../config/cloudinary.js';

// Create or update provider profile
const signKycDocument = (document) => {
  if (!document) return document;
  const value = document.toObject ? document.toObject() : { ...document };
  value.isPrivate = value.deliveryType === 'authenticated';
  if (value.isPrivate && value.publicId && value.resourceType && value.format) {
    value.url = cloudinary.utils.private_download_url(value.publicId, value.format, {
      resource_type: value.resourceType,
      type: 'authenticated',
      expires_at: Math.floor(Date.now() / 1000) + 60 * 60,
    });
  }
  return value;
};

const profileWithSignedDocuments = (profile) => {
  const value = profile.toObject ? profile.toObject() : { ...profile };
  for (const field of ['aadhaarDoc', 'panDoc', 'drivingLicenseDoc', 'udyamDoc', 'shopLicenseDoc']) {
    value[field] = signKycDocument(value[field]);
  }
  value.skills = (value.skills || []).map((skill) => ({
    ...skill,
    certificates: (skill.certificates || []).map(signKycDocument),
  }));
  return value;
};

export const upsertProfile = catchAsync(async (req, res) => {
  const userId = req.user._id;
  let profile = await ProviderProfile.findOne({ user: userId });

  const { requestVerification, ...restBody } = req.body;
  const updateData = {
    ...restBody,
    user: userId,
  };

  // Only set verification status when explicitly requested
  if (requestVerification) {
    updateData.kycStatus = 'submitted';
    updateData.overallStatus = 'pending_approval';
  }

  if (profile) {
    // Preserve existing status unless requesting verification
    if (!requestVerification) {
      delete updateData.overallStatus;
      delete updateData.kycStatus;
    }
    profile = await ProviderProfile.findOneAndUpdate(
      { user: userId },
      { $set: updateData },
      { new: true, runValidators: true }
    );
  } else {
    // New profile defaults to incomplete unless requesting verification
    if (!requestVerification) {
      updateData.kycStatus = 'pending';
      updateData.overallStatus = 'incomplete';
    }
    profile = await ProviderProfile.create(updateData);
  }

  // Update user role if not already provider
  const user = await User.findById(userId);
  if (user.role === 'customer') {
    user.role = 'provider';
    await user.save();
  }

  // Sync with Provider document so customer dashboard can find this provider
  let providerDoc = await Provider.findOne({ user: userId });
  const serviceSlugs = (profile.skills || []).map((s) => s.name?.toLowerCase().replace(/\s+/g, '-'));
  const serviceDocs = await Service.find({ slug: { $in: serviceSlugs } }).select('_id');
  const serviceIds = serviceDocs.map((s) => s._id);

  const providerData = {
    user: userId,
    businessName: profile.shopName || profile.bio?.slice(0, 50) || user.name,
    shopName: profile.shopName || '',
    bio: profile.bio || '',
    experienceYears: (profile.skills || []).reduce((sum, s) => sum + (s.experienceYears || 0), 0) / (profile.skills?.length || 1),
    services: serviceIds,
    skills: (profile.skills || []).map((s) => s.name),
    city: profile.address?.city || profile.primaryServiceArea || '',
    serviceRadiusKm: profile.maxTravelDistanceKm || 10,
    currentLocation: profile.address?.lat != null && profile.address?.lng != null
      ? { type: 'Point', coordinates: [Number(profile.address.lng), Number(profile.address.lat)] }
      : undefined,
    shopPhoto: profile.shopPhoto || '',
    profilePicture: profile.profilePicture || '',
    shopLocation: profile.shopLocation?.lat && profile.shopLocation?.lng
      ? { type: 'Point', coordinates: [profile.shopLocation.lng, profile.shopLocation.lat] }
      : undefined,
    shopAddress: profile.shopAddress || undefined,
    bankDetails: profile.bankDetails
      ? {
          accountName: profile.bankDetails.accountHolderName,
          accountNumber: profile.bankDetails.accountNumber,
          ifsc: profile.bankDetails.ifscCode,
          upiId: profile.bankDetails.upiId,
        }
      : undefined,
    verificationStatus: profile.overallStatus === 'approved'
      ? 'verified'
      : profile.overallStatus === 'rejected'
        ? 'rejected'
        : 'pending_verification',
  };

  if (providerDoc) {
    Object.assign(providerDoc, providerData);
    await providerDoc.save();
  } else {
    await Provider.create(providerData);
  }

  res.json({ success: true, message: requestVerification ? 'Profile submitted for review' : 'Profile saved', profile: profileWithSignedDocuments(profile) });
});

// Get my provider profile
export const getMyProfile = catchAsync(async (req, res) => {
  const profile = await ProviderProfile.findOne({ user: req.user._id })
    .populate('skills.category', 'name slug')
    .populate('primaryCategory', 'name slug');

  if (!profile) throw new AppError('Provider profile not found', 404);
  res.json({ success: true, profile: profileWithSignedDocuments(profile) });
});

// Toggle availability
export const toggleAvailability = catchAsync(async (req, res) => {
  const { isAvailable } = req.body;
  const profile = await ProviderProfile.findOneAndUpdate(
    { user: req.user._id },
    { $set: { isAvailable: Boolean(isAvailable) } },
    { new: true }
  );
  if (!profile) throw new AppError('Provider profile not found', 404);

  res.json({
    success: true,
    message: `You are now ${isAvailable ? 'available' : 'offline'}`,
    isAvailable: profile.isAvailable,
  });
});

// Update work schedule
export const updateSchedule = catchAsync(async (req, res) => {
  const { schedule } = req.body;
  const profile = await ProviderProfile.findOneAndUpdate(
    { user: req.user._id },
    { $set: { schedule } },
    { new: true }
  );
  if (!profile) throw new AppError('Provider profile not found', 404);
  res.json({ success: true, schedule: profile.schedule });
});

// Upload shop photo or profile picture
export const uploadImage = catchAsync(async (req, res) => {
  if (!req.file) throw new AppError('No file uploaded', 400);
  const { type } = req.body;
  if (!['shopPhoto', 'profilePicture'].includes(type)) throw new AppError('Invalid image type', 400);

  const result = await uploadToCloudinary(req.file.buffer, `providers/${req.user._id}/${type}`);

  const profile = await ProviderProfile.findOneAndUpdate(
    { user: req.user._id },
    { $set: { [type]: result.secure_url } },
    { new: true }
  );
  if (!profile) throw new AppError('Provider profile not found', 404);

  res.json({ success: true, message: 'Image uploaded', url: result.secure_url });
});

// Upload KYC document
export const uploadDocument = catchAsync(async (req, res) => {
  if (!req.file) throw new AppError('No file uploaded', 400);

  const { docType } = req.body;
  const allowedTypes = ['aadhaar', 'pan', 'driving_license', 'certificate', 'skill_proof', 'udyam', 'shop_license'];
  if (!allowedTypes.includes(docType)) throw new AppError('Invalid document type', 400);

  const profile = await ProviderProfile.findOne({ user: req.user._id });
  if (!profile) throw new AppError('Provider profile not found', 404);

  const selectedSkill = docType === 'certificate' || docType === 'skill_proof'
    ? profile.skills.id(req.body.skillId)
    : null;
  if ((docType === 'certificate' || docType === 'skill_proof') && !selectedSkill) {
    throw new AppError('Select the skill this certificate belongs to', 400);
  }

  const result = await uploadToCloudinary(req.file.buffer, `providers/${req.user._id}/${docType}`, { type: 'authenticated' });

  // Update specific doc field
  if (docType === 'aadhaar') {
    profile.aadhaarDoc = { url: result.secure_url, publicId: result.public_id, resourceType: result.resource_type, format: result.format, deliveryType: 'authenticated', type: docType };
  } else if (docType === 'pan') {
    profile.panDoc = { url: result.secure_url, publicId: result.public_id, resourceType: result.resource_type, format: result.format, deliveryType: 'authenticated', type: docType };
  } else if (docType === 'udyam') {
    profile.udyamDoc = { url: result.secure_url, publicId: result.public_id, resourceType: result.resource_type, format: result.format, deliveryType: 'authenticated', type: docType };
  } else if (docType === 'shop_license') {
    profile.shopLicenseDoc = { url: result.secure_url, publicId: result.public_id, resourceType: result.resource_type, format: result.format, deliveryType: 'authenticated', type: docType };
  } else if (docType === 'driving_license') {
    profile.drivingLicenseDoc = { url: result.secure_url, publicId: result.public_id, resourceType: result.resource_type, format: result.format, deliveryType: 'authenticated', type: docType };
  } else if (docType === 'certificate' || docType === 'skill_proof') {
    selectedSkill.certificates.push({ url: result.secure_url, publicId: result.public_id, resourceType: result.resource_type, format: result.format, deliveryType: 'authenticated', type: docType });
  }

  await profile.save();
  const signedUrl = cloudinary.utils.private_download_url(result.public_id, result.format, { resource_type: result.resource_type, type: 'authenticated', expires_at: Math.floor(Date.now() / 1000) + 60 * 60 });
  res.json({ success: true, message: 'Document uploaded', url: signedUrl, isPrivate: true });
});

// Update bank details
export const updateBankDetails = catchAsync(async (req, res) => {
  const profile = await ProviderProfile.findOneAndUpdate(
    { user: req.user._id },
    { $set: { bankDetails: { ...req.body, verified: false }, bankStatus: 'submitted' } },
    { new: true }
  );
  if (!profile) throw new AppError('Provider profile not found', 404);
  res.json({ success: true, message: 'Bank details updated', bankDetails: profile.bankDetails });
});

// ========================================
// Admin Endpoints
// ========================================

// List all provider profiles (admin)
export const listProviders = catchAsync(async (req, res) => {
  const { status, search, page = 1, limit = 20 } = req.query;
  const filter = {};
  if (status) filter.overallStatus = status;

  if (search) {
    const matchedUsers = await User.find({
      $or: [
        { name: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
        { phone: { $regex: search, $options: 'i' } },
      ],
    }).select('_id');
    filter.user = { $in: matchedUsers.map((u) => u._id) };
  }

  const profiles = await ProviderProfile.find(filter)
    .populate('user', 'name email phone avatar')
    .sort({ createdAt: -1 })
    .skip((+page - 1) * +limit)
    .limit(+limit);

  const total = await ProviderProfile.countDocuments(filter);

  res.json({ success: true, profiles: profiles.map(profileWithSignedDocuments), pagination: { page: +page, limit: +limit, total, pages: Math.ceil(total / +limit) } });
});

// Get single provider (admin)
export const getProviderById = catchAsync(async (req, res) => {
  const profile = await ProviderProfile.findById(req.params.id)
    .populate('user', 'name email phone avatar city state')
    .populate('skills.category', 'name slug')
    .populate('primaryCategory', 'name slug');
  if (!profile) throw new AppError('Provider not found', 404);
  res.json({ success: true, profile: profileWithSignedDocuments(profile) });
});

// Verify/reject provider (admin)
export const verifyProvider = catchAsync(async (req, res) => {
  const { status, rejectionReason, adminNotes } = req.body;
  const validStatuses = ['incomplete', 'pending_approval', 'approved', 'rejected', 'suspended'];
  if (!validStatuses.includes(status)) throw new AppError('Invalid status', 400);

  const profile = await ProviderProfile.findByIdAndUpdate(
    req.params.id,
    {
      $set: {
        overallStatus: status,
        rejectionReason: status === 'rejected' ? rejectionReason : undefined,
        adminNotes,
        ...(status === 'approved' && {
          kycStatus: 'verified',
          bankStatus: 'verified',
        }),
      },
    },
    { new: true }
  );

  if (!profile) throw new AppError('Provider not found', 404);

  // Sync Provider model verification status and create if missing
  const providerDoc = await Provider.findOne({ user: profile.user });
  if (providerDoc) {
    providerDoc.verificationStatus = status === 'approved'
      ? 'verified'
      : status === 'rejected'
        ? 'rejected'
        : status === 'suspended'
          ? 'suspended'
          : 'pending_verification';
    providerDoc.shopPhoto = profile.shopPhoto || providerDoc.shopPhoto;
    providerDoc.profilePicture = profile.profilePicture || providerDoc.profilePicture;
    providerDoc.shopLocation = profile.shopLocation?.lat && profile.shopLocation?.lng
      ? { type: 'Point', coordinates: [profile.shopLocation.lng, profile.shopLocation.lat] }
      : providerDoc.shopLocation;
    providerDoc.shopAddress = profile.shopAddress || providerDoc.shopAddress;
    providerDoc.city = profile.address?.city || profile.primaryServiceArea || providerDoc.city || '';
    providerDoc.skills = (profile.skills || []).map((s) => s.name);
    if (status !== 'approved') providerDoc.isOnline = false;
    await providerDoc.save();
  } else if (status === 'approved') {
    // Auto-create Provider document if missing
    await Provider.create({
      user: profile.user,
      verificationStatus: 'verified',
      city: profile.address?.city || profile.primaryServiceArea || '',
      currentLocation: profile.address?.lat != null && profile.address?.lng != null
        ? { type: 'Point', coordinates: [Number(profile.address.lng), Number(profile.address.lat)] }
        : undefined,
      bio: profile.bio || '',
      skills: (profile.skills || []).map((s) => s.name),
      serviceRadiusKm: profile.maxTravelDistanceKm || 10,
      shopPhoto: profile.shopPhoto || '',
      profilePicture: profile.profilePicture || '',
      shopLocation: profile.shopLocation?.lat && profile.shopLocation?.lng
        ? { type: 'Point', coordinates: [profile.shopLocation.lng, profile.shopLocation.lat] }
        : undefined,
      shopAddress: profile.shopAddress || undefined,
    });
  }

  // Notify provider
  const title = status === 'approved' ? 'Profile Verified' : status === 'rejected' ? 'Verification Rejected' : 'Profile Status Updated';
  const message = status === 'approved'
    ? 'Your profile has been verified. You can now start accepting bookings.'
    : status === 'rejected'
      ? `Your verification was rejected. Reason: ${rejectionReason || 'No reason provided.'}`
      : `Your profile status is now ${status}.`;

  await Notification.create({
    user: profile.user,
    title,
    message,
    type: 'system',
    link: '/provider/profile',
  });

  const io = req.app.get('io');
  if (io) {
    io.to(`user:${profile.user}`).emit('notification', { title, message });
  }

  res.json({ success: true, message: `Provider ${status}`, profile });
});

// Toggle provider availability (admin)
export const adminToggleProvider = catchAsync(async (req, res) => {
  const { isAvailable } = req.body;
  const profile = await ProviderProfile.findByIdAndUpdate(
    req.params.id,
    { $set: { isAvailable: Boolean(isAvailable) } },
    { new: true }
  );
  if (!profile) throw new AppError('Provider not found', 404);
  res.json({ success: true, message: `Provider ${isAvailable ? 'enabled' : 'disabled'}`, profile });
});
