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

const buildProviderKycDocuments = (profile) => {
  const documents = [];
  const fields = [
    ['aadhaar', profile.aadhaarDoc],
    ['pan', profile.panDoc],
    ['driving_license', profile.drivingLicenseDoc],
    ['udyam', profile.udyamDoc],
    ['shop_license', profile.shopLicenseDoc],
  ];
  for (const [type, document] of fields) {
    if (document?.url) documents.push({ type, url: document.url, status: document.verified ? 'approved' : 'pending', uploadedAt: document.uploadedAt || new Date() });
  }
  for (const skill of profile.skills || []) {
    for (const certificate of skill.certificates || []) {
      if (certificate?.url) documents.push({ type: 'skill_certificate', url: certificate.url, status: certificate.verified ? 'approved' : 'pending', uploadedAt: certificate.uploadedAt || new Date() });
    }
  }
  return documents;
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

  const { requestVerification, serviceSlugs: requestedServiceSlugs, ...restBody } = req.body;
  const updateData = {
    ...restBody,
    user: userId,
    ...(Array.isArray(requestedServiceSlugs) ? { serviceSlugs: requestedServiceSlugs } : {}),
  };

  // Only set verification status when explicitly requested
  if (requestVerification) {
    updateData.kycStatus = 'submitted';
    updateData.overallStatus = 'pending_approval';
  }

  if (profile) {
    // Existing shop coordinates are admin-controlled and immutable in self-service edits.
    delete updateData.shopLocation;
    if (updateData.address && typeof updateData.address === 'object') {
      delete updateData.address.lat;
      delete updateData.address.lng;
    }
    // Preserve existing status unless requesting verification
    if (!requestVerification) {
      delete updateData.overallStatus;
      delete updateData.kycStatus;
    }
    profile = await ProviderProfile.findOneAndUpdate(
      { user: userId },
      { $set: updateData },
      { returnDocument: 'after', runValidators: true }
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
  const serviceSlugs = Array.isArray(profile.serviceSlugs)
    ? [...new Set(profile.serviceSlugs.map((slug) => String(slug).trim().toLowerCase()).filter(Boolean))]
    : [...new Set((profile.skills || []).map((s) => s.name?.toLowerCase().replace(/\s+/g, '-')).filter(Boolean))];
  const serviceDocs = await Service.find({ slug: { $in: serviceSlugs }, isActive: true }).select('_id slug');
  const serviceIds = serviceDocs.map((s) => s._id);
  const coordinates = profile.shopLocation?.lat != null && profile.shopLocation?.lng != null
    ? [Number(profile.shopLocation.lng), Number(profile.shopLocation.lat)]
    : profile.address?.lat != null && profile.address?.lng != null
      ? [Number(profile.address.lng), Number(profile.address.lat)]
      : null;
  const validCoordinates = coordinates && coordinates.every(Number.isFinite)
    && coordinates[0] >= -180 && coordinates[0] <= 180
    && coordinates[1] >= -90 && coordinates[1] <= 90;

  const providerData = {
    user: userId,
    businessName: profile.shopName || profile.bio?.slice(0, 50) || user.name,
    shopName: profile.shopName || '',
    fullName: user.name || '',
    phone: user.phone || '',
    bio: profile.bio || '',
    experienceYears: (profile.skills || []).reduce((sum, s) => sum + (s.experienceYears || 0), 0) / (profile.skills?.length || 1),
    services: serviceIds,
    categories: serviceDocs.map((service) => service.slug),
    kycDocuments: buildProviderKycDocuments(profile),
    skills: (profile.skills || []).map((s) => s.name),
    city: profile.address?.city || profile.primaryServiceArea || '',
    serviceRadiusKm: Math.min(20, Math.max(1, Number(profile.maxTravelDistanceKm) || 20)),
    shopPhoto: profile.shopPhoto || '',
    profilePicture: profile.profilePicture || '',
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
    // Keep discoverability and provider availability governed by the same approved profile.
    // Availability is controlled by the provider's explicit online toggle.
    // Saving profile details must never silently put a provider online.
    isOnline: profile.overallStatus === 'approved' && Boolean(providerDoc?.isOnline),
  };

  // Editing documents or a bio must not make an old GPS fix appear fresh.
  if (validCoordinates) {
    const oldCoordinates = providerDoc?.currentLocation?.coordinates || [];
    const hasSavedPin = oldCoordinates.length === 2
      && oldCoordinates.every(Number.isFinite)
      && !(oldCoordinates[0] === 0 && oldCoordinates[1] === 0);
    // Only first-time profile creation may initialize the shop pin. Later edits
    // cannot silently replace the registered coordinates.
    if (!hasSavedPin) {
      providerData.currentLocation = { type: 'Point', coordinates };
      providerData.locationUpdatedAt = new Date();
      providerData.shopLocationVerificationStatus = 'pending';
    }
  }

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
  const requestedAvailable = Boolean(req.body.isAvailable);
  const profile = await ProviderProfile.findOne({ user: req.user._id });
  if (!profile) throw new AppError('Provider profile not found', 404);

  const provider = await Provider.findOne({ user: req.user._id });
  if (!provider) throw new AppError('Provider profile is not synced yet. Save your profile first.', 409);

  if (requestedAvailable) {
    if (provider.verificationStatus !== 'verified') {
      throw new AppError('Your KYC must be approved before going online.', 403);
    }
    if (provider.shopLocationVerificationStatus !== 'verified' || !provider.shopLocationVerifiedAt) {
      throw new AppError('Your permanent shop GPS pin must be approved by admin before going online.', 403);
    }
    const [lng, lat] = provider.currentLocation?.coordinates || [];
    const validLocation = Number.isFinite(lng) && Number.isFinite(lat)
      && !(lng === 0 && lat === 0)
      && provider.locationUpdatedAt
      && Date.now() - new Date(provider.locationUpdatedAt).getTime() <= 10 * 60 * 1000;
    if (!validLocation) {
      throw new AppError('Update your live GPS location before going online.', 400);
    }
  }

  profile.isAvailable = requestedAvailable;
  await profile.save();
  provider.isOnline = requestedAvailable;
  if (requestedAvailable) provider.lastOnlineAt = new Date();
  await provider.save();

  res.json({
    success: true,
    message: `You are now ${requestedAvailable ? 'available' : 'offline'}`,
    isAvailable: profile.isAvailable,
  });
});

// Update work schedule
export const updateSchedule = catchAsync(async (req, res) => {
  const { schedule } = req.body;
  const profile = await ProviderProfile.findOneAndUpdate(
    { user: req.user._id },
    { $set: { schedule } },
    { returnDocument: 'after' }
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
    { returnDocument: 'after', upsert: true, setDefaultsOnInsert: true }
  );

  await Provider.findOneAndUpdate(
    { user: req.user._id },
    { $set: { [type]: result.secure_url } },
    { returnDocument: 'after' }
  );

  res.json({ success: true, message: 'Image uploaded', url: result.secure_url });
});

// Upload KYC document
export const uploadDocument = catchAsync(async (req, res) => {
  if (!req.file) throw new AppError('No file uploaded', 400);

  const { docType } = req.body;
  const allowedTypes = ['aadhaar', 'pan', 'driving_license', 'certificate', 'skill_proof', 'udyam', 'shop_license'];
  if (!allowedTypes.includes(docType)) throw new AppError('Invalid document type', 400);

  const profile = await ProviderProfile.findOneAndUpdate(
    { user: req.user._id },
    { $setOnInsert: { user: req.user._id } },
    { returnDocument: 'after', upsert: true, setDefaultsOnInsert: true }
  );

  let selectedSkill = null;
  if (docType === 'certificate' || docType === 'skill_proof') {
    // Accept a service slug from the complete active catalogue, while retaining
    // compatibility with older clients that submit an existing skill subdocument ID.
    if (req.body.skillSlug) {
      const service = await Service.findOne({ slug: req.body.skillSlug, isActive: true }).select('name slug');
      if (!service) throw new AppError('Selected service was not found in the active catalogue.', 404);
      selectedSkill = profile.skills.find((skill) => skill.name.toLowerCase() === service.name.toLowerCase());
      if (!selectedSkill) {
        profile.skills.push({ name: service.name, experienceYears: 0 });
        selectedSkill = profile.skills[profile.skills.length - 1];
      }
    } else if (req.body.skillId) {
      selectedSkill = profile.skills.id(req.body.skillId);
    }
    if (!selectedSkill) {
      throw new AppError('Select a valid service for this certificate.', 400);
    }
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
  const provider = await Provider.findOne({ user: req.user._id });
  if (provider) {
    provider.kycDocuments = buildProviderKycDocuments(profile);
    await provider.save();
  }
  const signedUrl = cloudinary.utils.private_download_url(result.public_id, result.format, { resource_type: result.resource_type, type: 'authenticated', expires_at: Math.floor(Date.now() / 1000) + 60 * 60 });
  res.json({ success: true, message: 'Document uploaded', url: signedUrl, isPrivate: true });
});

// Update bank details
export const updateBankDetails = catchAsync(async (req, res) => {
  const profile = await ProviderProfile.findOneAndUpdate(
    { user: req.user._id },
    { $set: { bankDetails: { ...req.body, verified: false }, bankStatus: 'submitted' } },
    { returnDocument: 'after' }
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
    { returnDocument: 'after' }
  );

  if (!profile) throw new AppError('Provider not found', 404);

  // Sync Provider model verification status and create if missing
  const providerDoc = await Provider.findOne({ user: profile.user });
  const serviceSlugs = Array.isArray(profile.serviceSlugs) && profile.serviceSlugs.length
    ? profile.serviceSlugs
    : (profile.skills || []).map((s) => s.name?.toLowerCase().replace(/\s+/g, '-'));
  const serviceDocs = await Service.find({ slug: { $in: serviceSlugs } }).select('_id slug');
  const coords = profile.shopLocation?.lat != null && profile.shopLocation?.lng != null
    ? [Number(profile.shopLocation.lng), Number(profile.shopLocation.lat)]
    : profile.address?.lat != null && profile.address?.lng != null
      ? [Number(profile.address.lng), Number(profile.address.lat)]
      : null;
  const hasCoords = coords && coords.every(Number.isFinite) && !(coords[0] === 0 && coords[1] === 0);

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
    providerDoc.categories = serviceDocs.map((service) => service.slug);
    providerDoc.services = serviceDocs.map((service) => service._id);
    if (hasCoords) {
      const oldCoords = providerDoc.currentLocation?.coordinates || [];
      const hasSavedPin = oldCoords.length === 2
        && oldCoords.every(Number.isFinite)
        && !(oldCoords[0] === 0 && oldCoords[1] === 0);
      if (!hasSavedPin) {
        providerDoc.currentLocation = { type: 'Point', coordinates: coords };
        providerDoc.locationUpdatedAt = new Date();
      }
      // Profile/KYC approval does not approve the permanent shop pin.
      // Only the dedicated shop-location review endpoint can verify it.
      if (providerDoc.shopLocationVerificationStatus !== 'verified') {
        providerDoc.shopLocationVerificationStatus = 'pending';
        providerDoc.shopLocationVerifiedAt = undefined;
      }
    } else {
      providerDoc.shopLocationVerificationStatus = 'pending';
      providerDoc.shopLocationVerifiedAt = undefined;
      providerDoc.isOnline = false;
    }
    providerDoc.serviceRadiusKm = Math.min(20, Math.max(1, Number(profile.maxTravelDistanceKm) || 20));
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
      categories: serviceDocs.map((service) => service.slug),
      services: serviceDocs.map((service) => service._id),
      currentLocation: hasCoords
        ? { type: 'Point', coordinates: coords }
        : undefined,
      locationUpdatedAt: hasCoords ? new Date() : undefined,
      shopLocationVerificationStatus: 'pending',
      shopLocationVerifiedAt: undefined,
      bio: profile.bio || '',
      skills: (profile.skills || []).map((s) => s.name),
      serviceRadiusKm: Math.min(20, Math.max(1, Number(profile.maxTravelDistanceKm) || 20)),
      shopPhoto: profile.shopPhoto || '',
      profilePicture: profile.profilePicture || '',
      shopLocation: hasCoords
        ? { type: 'Point', coordinates: coords }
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
    { returnDocument: 'after' }
  );
  if (!profile) throw new AppError('Provider not found', 404);
  await Provider.findOneAndUpdate(
    { user: profile.user },
    { $set: { isOnline: Boolean(isAvailable) } }
  );
  res.json({ success: true, message: `Provider ${isAvailable ? 'enabled' : 'disabled'}`, profile });
});
