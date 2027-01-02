import Booking from '../models/Booking.js';
import Provider from '../models/Provider.js';
import Service from '../models/Service.js';
import { AppError } from '../utils/AppError.js';
import { calculateProviderScore } from './rankingService.js';

export const PLATFORM_RADIUS_KM = 20;
const ACTIVE_BOOKING_STATUSES = ['on_the_way', 'arrived', 'in_progress'];

export const distanceKm = (a, b) => {
  const toRad = (value) => (value * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2
    + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
};

export const resolveActiveService = async (serviceIdOrSlug) => {
  const value = String(serviceIdOrSlug || '').trim();
  if (!value) throw new AppError('Select a service from the active catalogue.', 400);
  const service = await Service.findOne({
    isActive: true,
    $or: [
      ...( /^[a-f\d]{24}$/i.test(value) ? [{ _id: value }] : []),
      { slug: value.toLowerCase() },
    ],
  });
  if (!service) throw new AppError('Selected service is not active in the service catalogue.', 404);
  return service;
};

export const providerOffersService = (provider, service) => (
  (provider.services || []).some((id) => String(id?._id || id) === String(service._id))
  || (provider.categories || []).some((slug) => String(slug).trim().toLowerCase() === service.slug)
);

/**
 * One server-side quote used by nearby discovery and booking creation.
 * Provider-specific pricing overrides catalogue/global defaults.
 */
export const buildProviderPriceQuote = (provider, service, distance) => {
  const configured = (provider.servicePricing || []).find(
    (item) => String(item.service?._id || item.service) === String(service._id)
  );
  const serviceFee = configured
    ? Math.max(0, Number(configured.serviceFee || 0))
    : 0;
  const labourCharge = configured
    ? Math.max(0, Number(configured.labourCharge || 0))
    : Math.max(0, Number(provider.labourCharge || 0));
  const travelRatePerKm = Math.max(0, Number(provider.travelRatePerKm || 0));
  const travelDistanceKm = Math.round(Number(distance || 0) * 100) / 100;
  const travelCharge = Math.round(Number(distance || 0) * travelRatePerKm * 100) / 100;
  const estimatedTotal = Math.round((serviceFee + labourCharge + travelCharge) * 100) / 100;
  return {
    isPricingConfigured: Boolean(configured),
    pricingQuote: {
      serviceFee,
      labourCharge,
      travelRatePerKm,
      travelDistanceKm,
      travelCharge,
      estimatedTotal,
    },
  };
};

const hasValidGps = (provider) => {
  const coordinates = provider.currentLocation?.coordinates;
  return Array.isArray(coordinates) && coordinates.length === 2
    && coordinates.every(Number.isFinite)
    && !(coordinates[0] === 0 && coordinates[1] === 0);
};

// Online is an explicit provider-controlled state. Do not expire it on logout or
// merely because the browser stopped sending GPS heartbeats; retain the last
// provider-published service location until the provider switches Offline.
export const isProviderDiscoverable = (provider) => (
  provider?.verificationStatus === 'verified'
  && provider?.shopLocationVerificationStatus === 'verified'
  && Boolean(provider?.shopLocationVerifiedAt)
  && provider?.isOnline === true
  && hasValidGps(provider)
);

// Discovery and booking must enforce the exact same provider-specific radius.
export const isWithinProviderRadius = (provider, distance) => {
  const distanceKmValue = Number(distance);
  const radiusKm = Math.min(PLATFORM_RADIUS_KM, Math.max(1, Number(provider?.serviceRadiusKm) || PLATFORM_RADIUS_KM));
  return Number.isFinite(distanceKmValue) && distanceKmValue >= 0 && distanceKmValue <= radiusKm;
};

// Live GPS is permitted only for a verified, online provider with an active journey.
export const canShareLiveLocation = (provider, activeJourneyCount) => (
  isProviderDiscoverable(provider) && Number(activeJourneyCount) > 0
);

const getScheduleDayRange = (scheduledAt) => {
  const start = new Date(scheduledAt);
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  return { start, end };
};

const findScheduledConflicts = async (providerIds, scheduledAt, timeSlot) => {
  if (!scheduledAt || !providerIds.length) return new Set();
  const { start, end } = getScheduleDayRange(scheduledAt);
  const conflicts = await Booking.distinct('provider', {
    provider: { $in: providerIds },
    scheduledAt: { $gte: start, $lt: end },
    timeSlot: timeSlot || '',
    status: { $nin: ['cancelled'] },
    $or: [{ paymentStatus: 'paid' }, { status: { $in: ACTIVE_BOOKING_STATUSES } }],
  });
  return new Set(conflicts.map(String));
};

export const getEligibleProvider = async ({
  providerId, service, customerLat, customerLng, scheduledAt, timeSlot,
}) => {
  const provider = await Provider.findById(providerId);
  if (!provider || provider.verificationStatus !== 'verified' || provider.isOnline !== true
    || provider.shopLocationVerificationStatus !== 'verified' || !provider.shopLocationVerifiedAt) {
    throw new AppError('Provider profile and shop location must be admin-verified and online. Please refresh nearby providers.', 409);
  }
  if (!providerOffersService(provider, service)) {
    throw new AppError('This provider does not offer the selected active service.', 409);
  }
  if (!hasValidGps(provider)) {
    throw new AppError('Provider service location is unavailable. Please refresh nearby providers.', 409);
  }

  const configuredPricing = (provider.servicePricing || []).some(
    (item) => String(item.service?._id || item.service) === String(service._id)
  );
  if (!configuredPricing) {
    throw new AppError('This provider has not configured a price for the selected service yet. Please choose another provider.', 409);
  }

  const [lng, lat] = provider.currentLocation.coordinates;
  const km = distanceKm({ lat: customerLat, lng: customerLng }, { lat, lng });
  if (!isWithinProviderRadius(provider, km)) {
    throw new AppError('Provider is outside the allowed service radius. Please refresh nearby providers.', 409);
  }

  const activeJob = await Booking.exists({
    provider: provider._id,
    status: { $in: ACTIVE_BOOKING_STATUSES },
  });
  if (activeJob) throw new AppError('Provider is currently completing another job. Choose another nearby provider.', 409);

  const scheduleConflicts = await findScheduledConflicts([provider._id], scheduledAt, timeSlot);
  if (scheduleConflicts.has(String(provider._id))) {
    throw new AppError('Provider is already booked for this date and time.', 409);
  }

  return { provider, distance: km };
};

export const findEligibleProviders = async ({ service, customerLat, customerLng, scheduledAt, timeSlot, limit = 50 }) => {
  const providerFilter = {
    verificationStatus: 'verified',
    shopLocationVerificationStatus: 'verified',
    shopLocationVerifiedAt: { $exists: true, $ne: null },
    isOnline: true,
    ...(service ? { $or: [{ services: service._id }, { categories: service.slug }] } : {}),
    // $nearSphere can conflict with an $or service filter on MongoDB.
    // $geoWithin keeps the 20 km geofence compatible with service matching;
    // exact distance and provider-specific radius are checked below.
    currentLocation: {
      $geoWithin: {
        $centerSphere: [[customerLng, customerLat], PLATFORM_RADIUS_KM / 6378.1],
      },
    },
  };
  const candidates = await Provider.find(providerFilter)
    .populate('services', 'name slug icon color basePrice image')
    .populate('user', 'name email phone avatar')
    .select('fullName shopName shopAddress user categories services experienceYears rating reviewCount profilePicture currentLocation serviceRadiusKm travelRatePerKm labourCharge servicePricing locationUpdatedAt verificationStatus shopLocationVerificationStatus shopLocationVerifiedAt isOnline')
    .limit(Math.min(200, Math.max(1, limit)))
    .lean();

  const candidateIds = candidates.map((provider) => provider._id);
  const [busyProviderIds, scheduleConflicts] = await Promise.all([
    Booking.distinct('provider', {
      provider: { $in: candidateIds },
      status: { $in: ACTIVE_BOOKING_STATUSES },
    }),
    findScheduledConflicts(candidateIds, scheduledAt, timeSlot),
  ]);
  const busy = new Set(busyProviderIds.map(String));

  return candidates
    .filter((provider) => {
      // Keep verified, online providers visible when their status changes to busy;
      // the customer UI labels them unavailable instead of making the card flicker.
      if ((service && !providerOffersService(provider, service)) || !isProviderDiscoverable(provider)) return false;
      const [lng, lat] = provider.currentLocation.coordinates;
      const exactDistance = distanceKm({ lat: customerLat, lng: customerLng }, { lat, lng });
      return isWithinProviderRadius(provider, exactDistance);
    })
    .map((provider) => {
      const [lng, lat] = provider.currentLocation.coordinates;
      const exactDistance = distanceKm({ lat: customerLat, lng: customerLng }, { lat, lng });
      const radius = Math.min(PLATFORM_RADIUS_KM, Math.max(1, Number(provider.serviceRadiusKm) || PLATFORM_RADIUS_KM));
      const ranking = calculateProviderScore(provider, customerLat, customerLng);
      const isBusy = busy.has(String(provider._id));
      const hasScheduleConflict = scheduleConflicts.has(String(provider._id));
      return {
        ...provider,
        isAvailable: !isBusy && !hasScheduleConflict && Boolean((provider.servicePricing || []).some((item) => String(item.service?._id || item.service) === String(service?._id))),
        isPricingConfigured: Boolean((provider.servicePricing || []).some((item) => String(item.service?._id || item.service) === String(service?._id))),
        availabilityReason: isBusy ? 'Currently completing another booking' : hasScheduleConflict ? 'Already booked for this date and time' : !((provider.servicePricing || []).some((item) => String(item.service?._id || item.service) === String(service?._id))) ? 'Provider has not set a price for this service' : '',
        ...buildProviderPriceQuote(provider, service || { _id: null, basePrice: 0 }, exactDistance),
        distance: Math.round(exactDistance * 10) / 10,
        matchScore: ranking.finalScore,
        matchBreakdown: ranking.breakdown,
        _eligibleRadius: radius,
        _exactDistance: exactDistance,
      };
    })
    .filter((provider) => provider._exactDistance <= provider._eligibleRadius)
    // Rank by trust, completion, response and distance; use exact distance as a stable tie-breaker.
    .sort((a, b) => b.matchScore - a.matchScore || a._exactDistance - b._exactDistance)
    .map(({ _eligibleRadius, _exactDistance, ...provider }) => provider);
};
