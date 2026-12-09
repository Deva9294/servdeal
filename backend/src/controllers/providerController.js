import Provider from '../models/Provider.js';
import User from '../models/User.js';
import ProviderProfile from '../models/ProviderProfile.js';
import Service from '../models/Service.js';
import mongoose from 'mongoose';
import { catchAsync } from '../utils/catchAsync.js';
import { AppError } from '../utils/AppError.js';

const kycChanged = (existingDocs, newDocs) => {
  if (!newDocs || !Array.isArray(newDocs)) return false;
  const oldTypes = new Set((existingDocs || []).map((d) => d.type));
  const newTypes = new Set(newDocs.map((d) => d.type));
  if (oldTypes.size !== newTypes.size) return true;
  for (const t of oldTypes) if (!newTypes.has(t)) return true;
  for (const t of newTypes) if (!oldTypes.has(t)) return true;
  return false;
};

export const registerProvider = catchAsync(async (req, res) => {
  const {
    name,
    shopName,
    shopAddress,
    city,
    state,
    pincode,
    location,
    services,
    experienceYears,
    skills,
    aadhaarNumber,
    panNumber,
    bankDetails,
    documents,
    shopPhoto,
    profilePhoto,
    maxServiceRadius = 20,
    travelRatePerKm = 0,
    labourCharge = 0,
  } = req.body;

  // Validation
  if (!location || location.lat == null || location.lng == null) {
    throw new AppError('Location is required. Enable GPS to auto-fetch coordinates.', 400);
  }
  if (!services || !Array.isArray(services) || services.length === 0) {
    throw new AppError('Select at least one service category.', 400);
  }
  if (!shopName || !shopAddress || !city || !state || !pincode) {
    throw new AppError('Shop details are required.', 400);
  }

  const travelRate = Number(travelRatePerKm);
  if (!Number.isFinite(travelRate) || travelRate < 0 || travelRate > 1000) {
    throw new AppError('Travel rate must be between ₹0 and ₹1000 per km.', 400);
  }

  const labourRate = Number(labourCharge);
  if (!Number.isFinite(labourRate) || labourRate < 0 || labourRate > 100000) {
    throw new AppError('Labour charge must be between ₹0 and ₹100000.', 400);
  }

  // Build KYC documents array
  const kycDocuments = [];
  if (documents?.aadhaar) {
    kycDocuments.push({ type: 'aadhaar', url: documents.aadhaar, number: aadhaarNumber });
  }
  if (documents?.pan) {
    kycDocuments.push({ type: 'pan', url: documents.pan, number: panNumber });
  }
  if (documents?.certificate) {
    kycDocuments.push({ type: 'skill_certificate', url: documents.certificate });
  }
  if (documents?.udyam) {
    kycDocuments.push({ type: 'udyam', url: documents.udyam });
  }
  if (documents?.shopLicense) {
    kycDocuments.push({ type: 'shop_license', url: documents.shopLicense });
  }

  let provider = await Provider.findOne({ user: req.user._id });

  const payload = {
    fullName: name || req.user.name || '',
    shopName: shopName || '',
    phone: req.user.phone || '',
    profilePicture: profilePhoto || '',
    shopPhoto: shopPhoto || '',
    categories: services || [],
    kycDocuments,
    bio: skills || '',
    skills: Array.isArray(skills) ? skills : (skills ? skills.split(',').map(s => s.trim()) : []),
    experienceYears: experienceYears || 0,
    bankDetails: bankDetails || {},
    currentLocation: { type: 'Point', coordinates: [location.lng, location.lat] },
    locationUpdatedAt: new Date(),
    verificationStatus: 'pending_verification',
    rejectionReason: '',
    serviceRadiusKm: Math.min(20, Math.max(1, Number(maxServiceRadius) || 20)),
    travelRatePerKm: travelRate,
    labourCharge: labourRate,
    shopAddress: {
      line1: shopAddress || '',
      city: city || '',
      state: state || '',
      pincode: pincode || '',
    },
  };

  if (provider) {
    Object.assign(provider, payload);
    await provider.save();
  } else {
    await User.findByIdAndUpdate(req.user._id, { role: 'provider' });
    provider = await Provider.create({ user: req.user._id, ...payload });
  }

  res.status(201).json({
    success: true,
    message: 'Registration submitted. Awaiting admin verification.',
    data: provider,
  });
});

export const getMyProviderProfile = catchAsync(async (req, res) => {
  const provider = await Provider.findOne({ user: req.user._id })
    .populate('services')
    .populate('user', 'name email phone avatar');
  if (!provider) throw new AppError('Provider profile not found', 404);
  res.json({ success: true, data: provider });
});

export const updateProvider = catchAsync(async (req, res) => {
  const provider = await Provider.findOne({ user: req.user._id });
  if (!provider) throw new AppError('Provider profile not found', 404);

  const allowedFields = [
    'fullName', 'shopName', 'phone', 'profilePicture',
    'bio', 'skills', 'experienceYears', 'bankDetails', 'availability',
    'shopAddress', 'shopPhoto', 'travelRatePerKm', 'labourCharge',
  ];
  const update = {};
  allowedFields.forEach((f) => {
    if (req.body[f] !== undefined) update[f] = req.body[f];
  });

  // The provider services screen submits service slugs. Resolve them against
  // the active database catalogue and keep both legacy Provider fields and
  // ProviderProfile's canonical serviceSlugs in sync.
  const requestedServices = req.body.services ?? req.body.categories;
  if (requestedServices !== undefined) {
    if (!Array.isArray(requestedServices)) {
      throw new AppError('Services must be selected from the active service catalogue.', 400);
    }
    const values = [...new Set(requestedServices.map((value) => String(value).trim()).filter(Boolean))];
    const ids = values.filter((value) => mongoose.Types.ObjectId.isValid(value));
    const slugs = values.filter((value) => !mongoose.Types.ObjectId.isValid(value)).map((value) => value.toLowerCase());
    const serviceFilter = { isActive: true, $or: [] };
    if (slugs.length) serviceFilter.$or.push({ slug: { $in: slugs } });
    if (ids.length) serviceFilter.$or.push({ _id: { $in: ids } });
    const serviceDocs = values.length ? await Service.find(serviceFilter).select('_id slug') : [];
    if (values.length && serviceDocs.length !== values.length) {
      throw new AppError('One or more selected services are not in the active catalogue. Refresh the service list and try again.', 400);
    }
    if (!serviceDocs.length) {
      throw new AppError('Select at least one active service you provide.', 400);
    }
    update.services = serviceDocs.map((service) => service._id);
    update.categories = serviceDocs.map((service) => service.slug);
    await ProviderProfile.findOneAndUpdate(
      { user: req.user._id },
      { $set: { serviceSlugs: update.categories } },
      { new: true }
    );
  }

  if (req.body.serviceRadiusKm !== undefined) {
    const radius = Number(req.body.serviceRadiusKm);
    if (!Number.isFinite(radius) || radius < 1 || radius > 20) {
      throw new AppError('Service radius must be between 1 and 20 km.', 400);
    }
    update.serviceRadiusKm = radius;
    await ProviderProfile.findOneAndUpdate(
      { user: req.user._id },
      { $set: { maxTravelDistanceKm: radius } },
      { new: true }
    );
  }

  if (req.body.labourCharge !== undefined) {
    const labour = Number(req.body.labourCharge);
    if (!Number.isFinite(labour) || labour < 0 || labour > 100000) throw new AppError('Labour charge must be between ₹0 and ₹100000.', 400);
    update.labourCharge = labour;
  }

  if (req.body.travelRatePerKm !== undefined) {
    const rate = Number(req.body.travelRatePerKm);
    if (!Number.isFinite(rate) || rate < 0 || rate > 1000) {
      throw new AppError('Travel rate must be between ₹0 and ₹1000 per km.', 400);
    }
    update.travelRatePerKm = rate;
  }

  // Handle KYC document updates
  if (req.body.kycDocuments && Array.isArray(req.body.kycDocuments)) {
    const kycWillChange = kycChanged(provider.kycDocuments, req.body.kycDocuments);
    update.kycDocuments = req.body.kycDocuments;
    if (kycWillChange) {
      update.verificationStatus = 'pending_verification';
      update.rejectionReason = '';
    }
  }

  // Auto-location update only
  if (req.body.location && req.body.location.lat != null && req.body.location.lng != null) {
    update.currentLocation = { type: 'Point', coordinates: [req.body.location.lng, req.body.location.lat] };
    update.locationUpdatedAt = new Date();
  }

  Object.assign(provider, update);
  await provider.save();

  res.json({ success: true, data: provider });
});

export const toggleOnline = catchAsync(async (req, res) => {
  const provider = await Provider.findOne({ user: req.user._id });
  if (!provider) throw new AppError('Provider profile not found', 404);
  if (provider.verificationStatus !== 'verified') {
    throw new AppError('Your provider profile must be verified before going online.', 403);
  }
  if (!provider.isOnline) {
    const [lng, lat] = provider.currentLocation?.coordinates || [];
    const locationFresh = provider.locationUpdatedAt && Date.now() - new Date(provider.locationUpdatedAt).getTime() <= 10 * 60 * 1000;
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0) || !locationFresh) {
      throw new AppError('Capture your current GPS location before going online.', 400);
    }
  }
  provider.isOnline = !provider.isOnline;
  if (provider.isOnline) provider.lastOnlineAt = new Date();
  await provider.save();

  // Keep the legacy Provider record and canonical ProviderProfile availability in sync.
  await ProviderProfile.findOneAndUpdate(
    { user: req.user._id },
    { $set: { isAvailable: provider.isOnline } },
    { upsert: false }
  );
  res.json({ success: true, data: { isOnline: provider.isOnline } });
});

export const getNearbyProviders = catchAsync(async (req, res) => {
  const { lat, lng, category, service: requestedService } = req.query;
  const serviceSlug = String(requestedService || category || '').trim().toLowerCase();
  const latitude = Number(lat);
  const longitude = Number(lng);
  if (lat == null || lng == null || !Number.isFinite(latitude) || !Number.isFinite(longitude) || latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
    throw new AppError('A valid customer location (lat, lng) is required.', 400);
  }

  const customerCoords = [longitude, latitude];
  // Provider shop GPS is a registered service-base location, not a short-lived live-tracking ping.
  // The geo query itself enforces the platform-wide 20 km customer radius.
  const maxDistanceMeters = 20_000;
  const matchStage = {
    verificationStatus: 'verified',
    isOnline: true,
  };

  // An empty category means "show every eligible nearby provider".
  // When a service is selected, resolve it against the same active catalogue used by customers.
  if (serviceSlug) {
    const service = await (await import('../models/Service.js')).default.findOne({ slug: serviceSlug, isActive: true }).select('_id slug');
    if (!service) throw new AppError('Selected service is not available.', 404);
    matchStage.$or = [
      { services: service._id },
      { categories: service.slug },
    ];
  }

  const pipeline = [
    {
      $geoNear: {
        near: { type: 'Point', coordinates: customerCoords },
        distanceField: 'distance',
        maxDistance: maxDistanceMeters,
        spherical: true,
        query: matchStage,
      },
    },
    // Enforce each provider's own service radius in addition to the platform 20 km cap.
    {
      $match: {
        $expr: {
          $lte: [
            '$distance',
            { $multiply: [{ $min: [20, { $max: [1, { $ifNull: ['$serviceRadiusKm', 20] }] }] }, 1000] },
          ],
        },
      },
    },
    { $sort: { distance: 1 } },
    { $limit: 200 },
    {
      $lookup: {
        from: 'users',
        localField: 'user',
        foreignField: '_id',
        as: 'user',
        pipeline: [{ $project: { name: 1, email: 1, phone: 1, avatar: 1 } }],
      },
    },
    { $unwind: { path: '$user', preserveNullAndEmptyArrays: true } },
    {
      $project: {
        fullName: 1,
        shopName: 1,
        categories: 1,
        skills: 1,
        experienceYears: 1,
        rating: 1,
        reviewCount: 1,
        completedJobs: 1,
        profilePicture: 1,
        shopPhoto: 1,
        shopAddress: 1,
        currentLocation: 1,
        serviceRadiusKm: 1,
        travelRatePerKm: 1,
        labourCharge: 1,
        distance: { $round: [{ $divide: ['$distance', 1000] }, 1] }, // km rounded
        user: 1,
      },
    },
  ];

  const providers = await Provider.aggregate(pipeline);
  res.json({ success: true, count: providers.length, data: providers });
});

// Update live GPS location (no manual address input)
export const updateLocation = catchAsync(async (req, res) => {
  const { lat, lng } = req.body;
  const latitude = Number(lat);
  const longitude = Number(lng);
  if (lat == null || lng == null || !Number.isFinite(latitude) || !Number.isFinite(longitude) || latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
    throw new AppError('Valid latitude and longitude are required.', 400);
  }
  const updatedAt = new Date();
  const provider = await Provider.findOneAndUpdate(
    { user: req.user._id },
    {
      $set: {
        currentLocation: { type: 'Point', coordinates: [longitude, latitude] },
        shopLocation: { type: 'Point', coordinates: [longitude, latitude] },
        locationUpdatedAt: updatedAt,
      },
    },
    { new: true }
  );
  if (!provider) throw new AppError('Provider profile not found', 404);

  await ProviderProfile.findOneAndUpdate(
    { user: req.user._id },
    {
      $set: {
        'shopLocation.lat': latitude,
        'shopLocation.lng': longitude,
        'address.lat': latitude,
        'address.lng': longitude,
      },
    }
  );
  res.json({ success: true, data: provider.currentLocation });
});
