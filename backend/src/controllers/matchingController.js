import Worker from '../models/Worker.js';
import JobPost from '../models/JobPost.js';
import Booking from '../models/Booking.js';
import { AppError } from '../utils/AppError.js';
import { catchAsync } from '../utils/catchAsync.js';

const distanceKm = (a, b) => {
  const toRad = (value) => (value * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2
    + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
};

const normalizeCoordinates = (coordinates) => {
  if (!Array.isArray(coordinates) || coordinates.length !== 2) return null;
  const [lng, lat] = coordinates.map(Number);
  if (!Number.isFinite(lng) || !Number.isFinite(lat) || (lng === 0 && lat === 0)) return null;
  return { lat, lng };
};

export const matchJobsForWorker = catchAsync(async (req, res) => {
  const worker = await Worker.findOne({ user: req.user._id }).populate('skills', 'name');
  if (!worker) throw new AppError('Worker profile not found. Complete your worker registration first.', 404);
  const location = normalizeCoordinates(worker.location?.coordinates);
  if (!location) throw new AppError('Update your current GPS location to find nearby jobs.', 400);

  if (!worker.availableForWork) {
    return res.json({ success: true, count: 0, matches: [], message: 'You are currently offline. Turn on availability to receive job matches.' });
  }

  const radiusKm = Math.min(100, Math.max(1, Number(req.query.radiusKm) || Number(worker.workingRadiusKm) || 20));
  const workerSkillIds = new Set((worker.skills || []).map((skill) => String(skill._id || skill)));
  const workerSkillNames = (worker.skills || []).map((skill) => String(skill.name || '').trim().toLowerCase()).filter(Boolean);

  const jobs = await JobPost.find({
    status: 'open',
    location: {
      $near: {
        $geometry: { type: 'Point', coordinates: [location.lng, location.lat] },
        $maxDistance: radiusKm * 1000,
      },
    },
  })
    .populate('skills', 'name')
    .populate({ path: 'employer', populate: { path: 'user', select: 'name avatar city' } })
    .limit(100);

  const matches = jobs.map((job) => {
    const requiredSkills = job.skills || [];
    const matchedSkills = requiredSkills.filter((skill) => workerSkillIds.has(String(skill._id))
      || workerSkillNames.includes(String(skill.name || '').trim().toLowerCase()));
    const skillScore = requiredSkills.length
      ? Math.round((matchedSkills.length / requiredSkills.length) * 45)
      : 20;

    const jobLocation = normalizeCoordinates(job.location?.coordinates);
    const distance = jobLocation ? distanceKm(location, jobLocation) : radiusKm;
    const distanceScore = Math.max(0, Math.round(30 * (1 - distance / radiusKm)));

    const budgetMax = Number(job.budgetMax || 0);
    const budgetMin = Number(job.budgetMin || 0);
    const wage = Number(worker.expectedDailyWage || 0);
    const wageScore = !wage || !budgetMax ? 8 : wage >= budgetMin && wage <= budgetMax ? 15 : wage <= budgetMax ? 10 : 0;

    const ageHours = Math.max(0, (Date.now() - new Date(job.createdAt).getTime()) / 3600000);
    const freshnessScore = ageHours <= 24 ? 10 : ageHours <= 72 ? 7 : 3;
    const score = Math.min(100, skillScore + distanceScore + wageScore + freshnessScore);

    return {
      job,
      score,
      distanceKm: Math.round(distance * 10) / 10,
      matchedSkills: matchedSkills.map((skill) => skill.name),
      breakdown: { skill: skillScore, distance: distanceScore, wage: wageScore, freshness: freshnessScore },
    };
  })
    .filter((match) => match.score > 0)
    .sort((a, b) => b.score - a.score || a.distanceKm - b.distanceKm)
    .slice(0, 30);

  res.json({ success: true, count: matches.length, matches });
});

export const matchWorkersForBooking = catchAsync(async (req, res) => {
  const booking = await Booking.findById(req.params.bookingId).populate('service', 'name');
  if (!booking) throw new AppError('Booking not found', 404);

  const lat = Number(booking.address?.lat);
  const lng = Number(booking.address?.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    throw new AppError('Booking has no valid service location.', 400);
  }

  const radiusKm = 20;
  const workers = await Worker.find({
    availableForWork: true,
    location: {
      $near: {
        $geometry: { type: 'Point', coordinates: [lng, lat] },
        $maxDistance: radiusKm * 1000,
      },
    },
  })
    .populate('user', 'name avatar phone city')
    .populate('skills', 'name')
    .limit(100);

  const serviceName = String(booking.service?.name || '').toLowerCase();
  const matches = workers.map((worker) => {
    const skillNames = (worker.skills || []).map((skill) => String(skill.name || '').toLowerCase());
    const skillMatch = skillNames.some((skill) => serviceName.includes(skill) || skill.includes(serviceName));
    const workerLocation = normalizeCoordinates(worker.location?.coordinates);
    const distance = workerLocation ? distanceKm({ lat, lng }, workerLocation) : radiusKm;
    const distanceScore = Math.max(0, Math.round(30 * (1 - distance / radiusKm)));
    const ratingScore = Number(worker.ratingAvg) >= 4.5 ? 20 : Number(worker.ratingAvg) >= 3.5 ? 15 : 5;
    const trustScore = Math.min(15, Math.round(Number(worker.trustScore || 0) * 0.15));
    const experienceScore = Math.min(10, Math.max(0, Number(worker.experienceYears || 0) * 2));
    const score = Math.min(100, (skillMatch ? 25 : 0) + distanceScore + ratingScore + trustScore + experienceScore);
    return {
      worker,
      score,
      distanceKm: Math.round(distance * 10) / 10,
      breakdown: { skill: skillMatch ? 25 : 0, distance: distanceScore, rating: ratingScore, trust: trustScore, experience: experienceScore },
    };
  })
    .sort((a, b) => b.score - a.score || a.distanceKm - b.distanceKm);

  res.json({ success: true, count: matches.length, matches });
});
