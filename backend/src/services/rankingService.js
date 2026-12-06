import Provider from '../models/Provider.js';
import Service from '../models/Service.js';
import Booking from '../models/Booking.js';
import Review from '../models/Review.js';

/**
 * Calculate distance between two coordinates in km using Haversine formula.
 */
export const calculateDistance = (lat1, lng1, lat2, lng2) => {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

const calculateDistanceScore = (distanceKm, maxRadius = 20) => {
  if (distanceKm <= 0) return 1;
  if (distanceKm >= maxRadius) return 0;
  return 1 - distanceKm / maxRadius;
};

const calculateRatingScore = (rating, reviewCount) => {
  if (!reviewCount) return 0.5;
  const confidence = Math.min(reviewCount / 50, 1);
  return (rating / 5) * confidence + 0.5 * (1 - confidence);
};

const calculateJobCompletionScore = (completed, total) => (total ? completed / total : 0.5);

const calculateResponseTimeScore = (minutes) => {
  if (!minutes || minutes <= 0) return 1;
  return Math.max(0, Math.min(1, 1 - minutes / 60));
};

const calculateAvailabilityScore = (isOnline, lastOnlineAt) => {
  if (isOnline) return 1;
  if (!lastOnlineAt) return 0.3;
  const minutes = (Date.now() - new Date(lastOnlineAt).getTime()) / 60000;
  if (minutes < 30) return 0.8;
  if (minutes < 120) return 0.5;
  return 0.3;
};

const calculateAcceptanceRateScore = (accepted, total) => (total ? accepted / total : 0.5);

/**
 * Final ranking: distance 35%, rating 25%, completed jobs 15%,
 * response time 10%, availability 10%, acceptance rate 5%.
 */
export const calculateProviderScore = (provider, customerLat, customerLng) => {
  const [lng, lat] = provider.currentLocation?.coordinates || [];
  const distanceKm = calculateDistance(customerLat, customerLng, lat, lng);
  const providerRadius = Math.min(20, Math.max(1, Number(provider.serviceRadiusKm) || 20));
  const distanceScore = calculateDistanceScore(distanceKm, providerRadius);
  const ratingScore = calculateRatingScore(provider.rating || 0, provider.reviewCount || 0);
  const jobCompletionScore = calculateJobCompletionScore(
    provider.completedJobs || 0,
    (provider.completedJobs || 0) + (provider.cancelledJobs || 0)
  );
  const responseTimeScore = calculateResponseTimeScore(provider.avgResponseTimeMinutes);
  const availabilityScore = calculateAvailabilityScore(provider.isOnline, provider.lastOnlineAt);
  const acceptanceRateScore = calculateAcceptanceRateScore(
    provider.acceptedJobs || 0,
    provider.totalJobRequests || 0
  );

  const finalScore =
    distanceScore * 0.35 +
    ratingScore * 0.25 +
    jobCompletionScore * 0.15 +
    responseTimeScore * 0.1 +
    availabilityScore * 0.1 +
    acceptanceRateScore * 0.05;

  return {
    providerId: provider._id,
    distanceKm: Math.round(distanceKm * 100) / 100,
    finalScore: Math.round(finalScore * 1000) / 1000,
    breakdown: {
      distanceScore: Math.round(distanceScore * 100) / 100,
      ratingScore: Math.round(ratingScore * 100) / 100,
      jobCompletionScore: Math.round(jobCompletionScore * 100) / 100,
      responseTimeScore: Math.round(responseTimeScore * 100) / 100,
      availabilityScore: Math.round(availabilityScore * 100) / 100,
      acceptanceRateScore: Math.round(acceptanceRateScore * 100) / 100,
    },
  };
};

/**
 * Find providers using the same canonical Provider fields as registration,
 * verification, availability and the customer nearby-provider endpoint.
 */
export const findRankedProviders = async ({
  serviceId,
  customerLat,
  customerLng,
  radiusKm = 20,
  limit = 20,
}) => {
  const lat = Number(customerLat);
  const lng = Number(customerLng);
  const radius = Math.min(20, Math.max(1, Number(radiusKm) || 20));
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    throw new TypeError('A valid customer latitude and longitude are required to find providers.');
  }

  const service = await Service.findById(serviceId).select('_id slug isActive');
  if (!service || service.isActive === false) return [];

  const providers = await Provider.find({
    verificationStatus: 'verified',
    isOnline: true,
    $or: [
      { services: service._id },
      { categories: service.slug },
    ],
    currentLocation: {
      $near: {
        $geometry: { type: 'Point', coordinates: [lng, lat] },
        $maxDistance: radius * 1000,
      },
    },
  })
    .limit(Math.max(limit * 5, limit))
    .populate('user', 'name phone avatar')
    .populate('services', 'name slug');

  const scored = providers
    .map((provider) => ({
      provider,
      score: calculateProviderScore(provider, lat, lng),
    }))
    .filter(({ provider, score }) => {
      const providerRadius = Math.min(20, Math.max(1, Number(provider.serviceRadiusKm) || 20));
      return score.distanceKm <= Math.min(radius, providerRadius);
    })
    .sort((a, b) => b.score.finalScore - a.score.finalScore)
    .slice(0, limit);

  return scored.map(({ provider, score }) => ({
    ...score,
    provider,
  }));
};

/**
 * Update provider analytics after job completion.
 */
export const updateProviderStats = async (providerId) => {
  const provider = await Provider.findById(providerId);
  if (!provider) return;

  const completed = await Booking.countDocuments({ provider: providerId, status: 'completed' });
  const cancelled = await Booking.countDocuments({ provider: providerId, status: 'cancelled' });
  const totalRequests = await Booking.countDocuments({ provider: providerId });
  const accepted = Math.max(0, totalRequests - cancelled);

  const avgRating = await Review.aggregate([
    { $match: { provider: providerId } },
    { $group: { _id: null, avg: { $avg: '$rating' } } },
  ]);

  provider.completedJobs = completed;
  provider.cancelledJobs = cancelled;
  provider.totalJobRequests = totalRequests;
  provider.acceptedJobs = accepted;
  if (avgRating.length) provider.rating = avgRating[0].avg;
  provider.reviewCount = await Review.countDocuments({ provider: providerId });
  await provider.save();
};
