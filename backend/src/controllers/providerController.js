import mongoose from 'mongoose';
import Provider from '../models/Provider.js';
import User from '../models/User.js';
import ProviderProfile from '../models/ProviderProfile.js';
import Service from '../models/Service.js';
import Booking from '../models/Booking.js';
import { findEligibleProviders, isProviderDiscoverable, canShareLiveLocation, resolveActiveService } from '../services/providerMatchingService.js';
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
  const requestedServices = [...new Set(services.map((value) => String(value).trim()).filter(Boolean))];
  const serviceIds = requestedServices.filter((value) => mongoose.Types.ObjectId.isValid(value));
  const serviceSlugs = requestedServices.filter((value) => !mongoose.Types.ObjectId.isValid(value)).map((value) => value.toLowerCase());
  const activeServices = await Service.find({
    isActive: true,
    $or: [
      ...(serviceIds.length ? [{ _id: { $in: serviceIds } }] : []),
      ...(serviceSlugs.length ? [{ slug: { $in: serviceSlugs } }] : []),
    ],
  }).select('_id slug');
  if (activeServices.length !== requestedServices.length) {
    throw new AppError('One or more selected services are not active in the catalogue.', 400);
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
    categories: activeServices.map((service) => service.slug),
    services: activeServices.map((service) => service._id),
    kycDocuments,
    bio: skills || '',
    skills: Array.isArray(skills) ? skills : (skills ? skills.split(',').map(s => s.trim()) : []),
    experienceYears: experienceYears || 0,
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
    // The registered shop pin is permanent. Re-registration cannot silently move it.
    const savedCoordinates = provider.currentLocation?.coordinates || [];
    const requestedCoordinates = [Number(location.lng), Number(location.lat)];
    const hasSavedPin = savedCoordinates.length === 2
      && savedCoordinates.every(Number.isFinite)
      && !(savedCoordinates[0] === 0 && savedCoordinates[1] === 0);
    Object.assign(provider, payload);
    // Re-registration must not clear a previously saved payout account when
    // the registration form omits bank details.
    if (bankDetails && typeof bankDetails === 'object' && Object.keys(bankDetails).length) {
      provider.bankDetails = bankDetails;
    }
    provider.isOnline = false;
    if (!hasSavedPin) {
      provider.currentLocation = { type: 'Point', coordinates: requestedCoordinates };
      provider.locationUpdatedAt = new Date();
      provider.shopLocationVerificationStatus = 'pending';
    } else if (savedCoordinates[0] !== requestedCoordinates[0] || savedCoordinates[1] !== requestedCoordinates[1]) {
      provider.shopLocationChangeRequest = {
        coordinates: requestedCoordinates,
        requestedAt: new Date(),
        status: 'pending',
        reason: 'Provider requested a shop location change during re-registration.',
      };
    }
    await provider.save();
  } else {
    await User.findByIdAndUpdate(req.user._id, { role: 'provider' });
    provider = await Provider.create({
      user: req.user._id,
      ...payload,
      ...(bankDetails && typeof bankDetails === 'object' && Object.keys(bankDetails).length ? { bankDetails } : {}),
      currentLocation: { type: 'Point', coordinates: [Number(location.lng), Number(location.lat)] },
      locationUpdatedAt: new Date(),
      shopLocationVerificationStatus: 'pending',
      isOnline: false,
    });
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
  const data = provider.toObject();
  if (data.bankDetails?.accountNumber) {
    const account = String(data.bankDetails.accountNumber);
    data.bankDetails.accountNumber = `••••••${account.slice(-4)}`;
  }
  res.json({ success: true, data });
});

export const updateProvider = catchAsync(async (req, res) => {
  const provider = await Provider.findOne({ user: req.user._id });
  if (!provider) throw new AppError('Provider profile not found', 404);

  const allowedFields = [
    'fullName', 'shopName', 'phone', 'profilePicture', 'categories',
    'bio', 'skills', 'experienceYears', 'bankDetails', 'availability',
    'shopAddress', 'shopPhoto', 'travelRatePerKm', 'labourCharge',
  ];
  const update = {};
  allowedFields.forEach((f) => {
    if (f !== 'bankDetails' && req.body[f] !== undefined) update[f] = req.body[f];
  });
  if (req.body.bankDetails !== undefined) {
    const bank = req.body.bankDetails || {};
    const accountName = String(bank.accountName || '').trim();
    const accountNumber = String(bank.accountNumber || '').replace(/\s/g, '');
    const ifsc = String(bank.ifsc || '').trim().toUpperCase();
    const upiId = String(bank.upiId || '').trim();
    const isMasked = accountNumber.includes('•');
    // The earnings form intentionally leaves accountNumber blank when editing
    // holder name, IFSC or UPI. Preserve the existing account unless a new
    // full account number is supplied; never overwrite it with an empty value.
    const existingAccount = String(provider.bankDetails?.accountNumber || '');
    const finalAccount = (!accountNumber || isMasked) ? existingAccount : accountNumber;
    if (!accountName || accountName.length > 100) throw new AppError('Enter the bank account holder name.', 400);
    if (!/^\d{9,18}$/.test(finalAccount)) throw new AppError('Bank account number must contain 9 to 18 digits.', 400);
    if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc)) throw new AppError('Enter a valid 11-character IFSC code.', 400);
    if (upiId && !/^[\w.\-]{2,256}@[\w.-]{2,64}$/.test(upiId)) throw new AppError('Enter a valid UPI ID or leave it blank.', 400);
    update.bankDetails = { accountName, accountNumber: finalAccount, ifsc, upiId };
  }

  // The provider services screen submits catalogue slugs. Persist both the
  // canonical Service ObjectIds and their slugs so nearby discovery and
  // booking validation use the same active catalogue.
  if (req.body.services !== undefined) {
    if (!Array.isArray(req.body.services)) {
      throw new AppError('Services must be an array of active service IDs or slugs.', 400);
    }
    const requested = [...new Set(req.body.services.map((value) => String(value).trim()).filter(Boolean))];
    const idValues = requested.filter((value) => mongoose.Types.ObjectId.isValid(value));
    const slugValues = requested.filter((value) => !mongoose.Types.ObjectId.isValid(value));
    const activeServices = requested.length
      ? await Service.find({
          isActive: true,
          $or: [
            ...(idValues.length ? [{ _id: { $in: idValues } }] : []),
            ...(slugValues.length ? [{ slug: { $in: slugValues } }] : []),
          ],
        }).select('_id slug')
      : [];
    if (activeServices.length !== requested.length) {
      throw new AppError('One or more selected services are not active in the service catalogue. Refresh the service list and try again.', 400);
    }
    update.services = activeServices.map((service) => service._id);
    update.categories = activeServices.map((service) => service.slug);
  }

  if (req.body.servicePricing !== undefined) {
    if (!Array.isArray(req.body.servicePricing)) throw new AppError('Service pricing must be an array.', 400);
    const selectedIds = (update.services || provider.services || []).map((id) => String(id));
    const seen = new Set();
    update.servicePricing = req.body.servicePricing.map((item) => {
      const serviceId = String(item.serviceId || item.service || '').trim();
      if (!mongoose.Types.ObjectId.isValid(serviceId) || !selectedIds.includes(serviceId)) throw new AppError('Pricing can only be set for selected services.', 400);
      if (seen.has(serviceId)) throw new AppError('Duplicate service pricing entry.', 400);
      seen.add(serviceId);
      const serviceFee = Number(item.serviceFee), labour = Number(item.labourCharge);
      if (!Number.isFinite(serviceFee) || serviceFee < 0 || serviceFee > 100000) throw new AppError('Service fee must be between ₹0 and ₹100000.', 400);
      if (!Number.isFinite(labour) || labour < 0 || labour > 100000) throw new AppError('Per-service labour charge must be between ₹0 and ₹100000.', 400);
      return { service: serviceId, serviceFee, labourCharge: labour };
    });
  }

  if (req.body.serviceRadiusKm !== undefined) {
    const radius = Number(req.body.serviceRadiusKm);
    if (!Number.isFinite(radius) || radius < 1 || radius > 20) {
      throw new AppError('Service radius must be between 1 and 20 km.', 400);
    }
    update.serviceRadiusKm = radius;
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

  // Shop coordinates are immutable in provider self-service updates.
  // Moving GPS must use PATCH /location and is stored separately.

  Object.assign(provider, update);
  await provider.save();

  const response = provider.toObject();
  if (response.bankDetails?.accountNumber) response.bankDetails.accountNumber = `••••••${String(response.bankDetails.accountNumber).slice(-4)}`;
  res.json({ success: true, data: response });
});


export const updateShopLocation = catchAsync(async (req, res) => {
  const latitude = Number(req.body.lat);
  const longitude = Number(req.body.lng);
  if (req.body.lat == null || req.body.lng == null
    || !Number.isFinite(latitude) || !Number.isFinite(longitude)
    || latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180
    || (latitude === 0 && longitude === 0)) {
    throw new AppError('Choose a valid shop GPS pin. Coordinates 0,0 are not allowed.', 400);
  }

  const provider = await Provider.findOne({ user: req.user._id });
  if (!provider) throw new AppError('Provider profile not found.', 404);

  const existing = provider.currentLocation?.coordinates || [];
  const hasApprovedPin = provider.shopLocationVerificationStatus === 'verified'
    && Boolean(provider.shopLocationVerifiedAt)
    && existing.length === 2
    && Number.isFinite(Number(existing[0]))
    && Number.isFinite(Number(existing[1]))
    && !(Number(existing[0]) === 0 && Number(existing[1]) === 0);

  if (hasApprovedPin) {
    provider.shopLocationChangeRequest = {
      coordinates: [longitude, latitude],
      requestedAt: new Date(),
      status: 'pending',
      reason: 'Provider submitted a shop location change for admin review.',
    };
  } else {
    provider.currentLocation = { type: 'Point', coordinates: [longitude, latitude] };
    provider.locationUpdatedAt = new Date();
    provider.shopLocationVerificationStatus = 'pending';
    provider.shopLocationVerifiedAt = undefined;
    provider.shopLocationChangeRequest = {
      coordinates: [longitude, latitude],
      requestedAt: new Date(),
      status: 'pending',
      reason: 'Provider submitted initial shop GPS pin for admin review.',
    };
  }

  provider.isOnline = false;
  await provider.save();
  res.json({
    success: true,
    message: 'Shop GPS submitted. Admin approval is required before you can go online.',
    data: {
      shopLocationVerificationStatus: provider.shopLocationVerificationStatus,
      shopLocationVerifiedAt: provider.shopLocationVerifiedAt,
      currentLocation: provider.currentLocation,
      shopLocationChangeRequest: provider.shopLocationChangeRequest,
      isOnline: provider.isOnline,
    },
  });
});

export const toggleOnline = catchAsync(async (req, res) => {
  const provider = await Provider.findOne({ user: req.user._id });
  if (!provider) throw new AppError('Provider profile not found', 404);
  if (provider.verificationStatus !== 'verified') {
    throw new AppError('Your provider profile must be verified before going online.', 403);
  }
  if (provider.shopLocationVerificationStatus !== 'verified' || !provider.shopLocationVerifiedAt) {
    throw new AppError('Your shop GPS pin must be approved by admin before going online.', 403);
  }
  if (!provider.isOnline) {
    const [lng, lat] = provider.currentLocation?.coordinates || [];
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) {
      throw new AppError('Your admin-approved shop GPS pin is invalid. Request a shop location review before going online.', 400);
    }
  } else {
    const activeJourney = await Booking.exists({ provider: provider._id, status: 'on_the_way' });
    if (activeJourney) throw new AppError('You cannot go offline while travelling to an active booking.', 409);
    provider.liveLocation = undefined;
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
  const { lat, lng, category, service: requestedService, scheduledAt, timeSlot } = req.query;
  const latitude = Number(lat);
  const longitude = Number(lng);
  if (lat == null || lng == null || !Number.isFinite(latitude) || !Number.isFinite(longitude)
    || latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
    throw new AppError('A valid customer location (lat, lng) is required.', 400);
  }

  const requestedServiceValue = String(requestedService || category || '').trim();
  // Accept both canonical service slugs (web clients) and Service ObjectIds
  // (native/mobile clients) through the same active-catalogue resolver.
  const service = requestedServiceValue
    ? await resolveActiveService(requestedServiceValue)
    : null;

  const providers = await findEligibleProviders({
    service,
    customerLat: latitude,
    customerLng: longitude,
    scheduledAt,
    timeSlot,
    limit: 100,
  });
  res.json({ success: true, count: providers.length, data: providers });
});

// Update live GPS location (no manual address input)
export const updateLocation = catchAsync(async (req, res) => {
  const { lat, lng } = req.body;
  const latitude = Number(lat);
  const longitude = Number(lng);
  if (lat == null || lng == null || !Number.isFinite(latitude) || !Number.isFinite(longitude)
    || latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
    throw new AppError('Valid latitude and longitude are required.', 400);
  }

  const provider = await Provider.findOne({ user: req.user._id });
  if (!provider) throw new AppError('Provider profile not found', 404);
  // The permanent shop pin remains unchanged. Moving GPS is accepted only
  // while the provider is online and travelling to an accepted booking.
  const activeBookings = await Booking.find({
    provider: provider._id,
    status: 'on_the_way',
  }).select('_id address');
  if (!isProviderDiscoverable(provider)) {
    throw new AppError('Only an admin-approved online provider can publish live GPS.', 403);
  }
  if (!canShareLiveLocation(provider, activeBookings.length)) {
    throw new AppError('Live GPS is shared only while travelling to an accepted booking.', 409);
  }

  const updatedAt = new Date();
  provider.liveLocation = { lat: latitude, lng: longitude, updatedAt };
  await provider.save();
  const toRad = (value) => (value * Math.PI) / 180;
  const distanceKm = (a, b) => {
    const dLat = toRad(b.lat - a.lat);
    const dLng = toRad(b.lng - a.lng);
    const h = Math.sin(dLat / 2) ** 2
      + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
    return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  };
  await Promise.all(activeBookings.map((booking) => {
    const update = { providerLocation: { lat: latitude, lng: longitude, updatedAt } };
    const customerLat = Number(booking.address?.lat);
    const customerLng = Number(booking.address?.lng);
    if (Number.isFinite(customerLat) && Number.isFinite(customerLng)) {
      const km = distanceKm({ lat: latitude, lng: longitude }, { lat: customerLat, lng: customerLng });
      update.etaMinutes = Math.max(1, Math.ceil((km / 25) * 60));
    }
    return Booking.updateOne({ _id: booking._id, status: 'on_the_way' }, { $set: update });
  }));

  res.json({
    success: true,
    data: { liveLocation: provider.liveLocation, activeBookingsUpdated: activeBookings.length },
  });
});

const PROVIDER_DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
const DEFAULT_PROVIDER_SETTINGS = {
  notificationSound: true,
  autoAcceptBookings: false,
  navigationApp: 'google-maps',
};

export const getProviderSettings = catchAsync(async (req, res) => {
  const provider = await Provider.findOne({ user: req.user._id }).select('settings');
  if (!provider) throw new AppError('Provider profile not found', 404);
  res.json({ success: true, data: { ...DEFAULT_PROVIDER_SETTINGS, ...(provider.settings || {}) } });
});

export const updateProviderSettings = catchAsync(async (req, res) => {
  const provider = await Provider.findOne({ user: req.user._id });
  if (!provider) throw new AppError('Provider profile not found', 404);

  const update = {};
  if (req.body.notificationSound !== undefined) {
    if (typeof req.body.notificationSound !== 'boolean') throw new AppError('Invalid notification sound setting.', 400);
    update.notificationSound = req.body.notificationSound;
  }
  if (req.body.autoAcceptBookings !== undefined) {
    if (typeof req.body.autoAcceptBookings !== 'boolean') throw new AppError('Invalid auto-accept setting.', 400);
    update.autoAcceptBookings = req.body.autoAcceptBookings;
  }
  if (req.body.navigationApp !== undefined) {
    if (!['google-maps', 'waze', 'apple-maps'].includes(req.body.navigationApp)) {
      throw new AppError('Choose a supported navigation app.', 400);
    }
    update.navigationApp = req.body.navigationApp;
  }

  provider.settings = { ...DEFAULT_PROVIDER_SETTINGS, ...(provider.settings || {}), ...update };
  await provider.save();
  res.json({ success: true, data: provider.settings });
});

export const getProviderAvailability = catchAsync(async (req, res) => {
  const provider = await Provider.findOne({ user: req.user._id }).select('availability');
  if (!provider) throw new AppError('Provider profile not found', 404);

  const slots = PROVIDER_DAYS.map((day) => {
    const value = provider.availability?.[day] || {};
    const timeRange = Array.isArray(value.slots) && value.slots[0] ? value.slots[0] : '09:00-18:00';
    const [startTime, endTime] = timeRange.split('-');
    return {
      day: day.charAt(0).toUpperCase() + day.slice(1),
      startTime: startTime || '09:00',
      endTime: endTime || '18:00',
      isAvailable: value.enabled ?? day !== 'sunday',
    };
  });
  res.json({ success: true, data: slots });
});

export const updateProviderAvailability = catchAsync(async (req, res) => {
  const provider = await Provider.findOne({ user: req.user._id });
  if (!provider) throw new AppError('Provider profile not found', 404);
  if (!Array.isArray(req.body.slots) || req.body.slots.length !== 7) {
    throw new AppError('Availability must include all seven days.', 400);
  }

  const normalized = {};
  for (const slot of req.body.slots) {
    const day = String(slot.day || '').trim().toLowerCase();
    if (!PROVIDER_DAYS.includes(day)) throw new AppError('Invalid availability day.', 400);
    const startTime = String(slot.startTime || '');
    const endTime = String(slot.endTime || '');
    const timePattern = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
    if (!timePattern.test(startTime) || !timePattern.test(endTime) || startTime >= endTime) {
      throw new AppError(`Invalid working hours for ${slot.day}.`, 400);
    }
    normalized[day] = {
      enabled: Boolean(slot.isAvailable),
      slots: [`${startTime}-${endTime}`],
    };
  }

  if (PROVIDER_DAYS.some((day) => !normalized[day])) throw new AppError('All seven days are required.', 400);
  provider.availability = normalized;
  await provider.save();
  res.json({ success: true, data: req.body.slots });
});

export const getPublicProviderProfile = catchAsync(async (req, res) => {
  const provider = await Provider.findOne({
    _id: req.params.id,
    verificationStatus: 'verified',
  })
    .populate('user', 'name email phone avatar')
    .populate('services', 'name slug icon color basePrice')
    .select('fullName shopName shopAddress user services categories experienceYears rating reviewCount completedJobs totalJobRequests acceptedJobs bio skills profilePicture shopPhoto verificationStatus availability servicePricing travelRatePerKm labourCharge createdAt')
    .lean();

  if (!provider) throw new AppError('Verified provider profile not found.', 404);

  const jobsCompleted = Number(provider.completedJobs || 0);
  const jobsRequested = Number(provider.totalJobRequests || 0);
  const jobsAccepted = Number(provider.acceptedJobs || 0);
  const safePricing = (provider.servicePricing || []).map((item) => ({
    service: item.service,
    serviceFee: Number(item.serviceFee || 0),
    labourCharge: Number(item.labourCharge || 0),
  }));

  res.json({
    success: true,
    data: {
      _id: provider._id,
      name: provider.fullName || provider.user?.name || 'Service Provider',
      email: provider.user?.email || '',
      phone: provider.phone || provider.user?.phone || '',
      avatar: provider.profilePicture || provider.user?.avatar || '',
      shopName: provider.shopName || '',
      shopPhoto: provider.shopPhoto || '',
      shopAddress: provider.shopAddress || {},
      experienceYears: Number(provider.experienceYears || 0),
      rating: Number(provider.rating || 0),
      reviewCount: Number(provider.reviewCount || 0),
      completedJobs: jobsCompleted,
      totalJobRequests: jobsRequested,
      acceptedJobs: jobsAccepted,
      bio: provider.bio || '',
      skills: provider.skills || [],
      categories: provider.categories || [],
      services: provider.services || [],
      servicePricing: safePricing,
      travelRatePerKm: Number(provider.travelRatePerKm || 0),
      labourCharge: Number(provider.labourCharge || 0),
      verified: true,
      memberSince: provider.createdAt || null,
    },
  });
});
