import Worker from '../models/Worker.js';
import JobPost from '../models/JobPost.js';
import Skill from '../models/Skill.js';
import { AppError } from '../utils/AppError.js';
import { catchAsync } from '../utils/catchAsync.js';

const normalizeLocation = (location) => {
  const coordinates = location?.coordinates;
  if (!Array.isArray(coordinates) || coordinates.length !== 2) {
    throw new AppError('Current GPS location is required to register as a nearby worker.', 400);
  }
  const [lng, lat] = coordinates.map(Number);
  if (!Number.isFinite(lng) || !Number.isFinite(lat) || lng < -180 || lng > 180 || lat < -90 || lat > 90 || (lng === 0 && lat === 0)) {
    throw new AppError('A valid GPS location is required.', 400);
  }
  return { type: 'Point', coordinates: [lng, lat] };
};

export const registerWorker = catchAsync(async (req, res) => {
  const existing = await Worker.findOne({ user: req.user._id });
  if (existing) throw new AppError('Worker profile already exists', 409);

  const { skills, experienceYears, expectedDailyWage, expectedMonthlySalary, availabilityType, workingRadiusKm, location } = req.body;
  if (!Array.isArray(skills) || skills.length === 0) throw new AppError('Select at least one skill.', 400);
  const uniqueSkills = [...new Set(skills.map((value) => String(value)))];
  const validSkills = await Skill.find({ _id: { $in: uniqueSkills }, isActive: true }).select('_id');
  if (validSkills.length !== uniqueSkills.length) throw new AppError('One or more selected skills are not active in the master service catalogue.', 400);
  const worker = await Worker.create({
    user: req.user._id,
    skills: validSkills.map((skill) => skill._id),
    experienceYears: Number(experienceYears || 0),
    expectedDailyWage: Number(expectedDailyWage || 0),
    expectedMonthlySalary: Number(expectedMonthlySalary || 0),
    availabilityType,
    workingRadiusKm: Number(workingRadiusKm || 10),
    location: normalizeLocation(location),
  });

  res.status(201).json({ success: true, worker });
});

export const getMyWorkerProfile = catchAsync(async (req, res) => {
  const worker = await Worker.findOne({ user: req.user._id }).populate('skills', 'name category');
  if (!worker) throw new AppError('Worker profile not found', 404);
  res.json({ success: true, worker });
});

export const updateMyWorkerProfile = catchAsync(async (req, res) => {
  const worker = await Worker.findOne({ user: req.user._id });
  if (!worker) throw new AppError('Worker profile not found', 404);

  const allowedFields = ['experienceYears', 'expectedDailyWage', 'expectedMonthlySalary', 'availabilityType', 'availableForWork', 'availability', 'workingRadiusKm', 'bio'];
  for (const field of allowedFields) {
    if (req.body[field] !== undefined) worker[field] = req.body[field];
  }
  if (req.body.skills !== undefined) {
    if (!Array.isArray(req.body.skills)) throw new AppError('Skills must be an array.', 400);
    const uniqueSkills = [...new Set(req.body.skills.map((value) => String(value)))];
    const validSkills = await Skill.find({ _id: { $in: uniqueSkills }, isActive: true }).select('_id');
    if (validSkills.length !== uniqueSkills.length) throw new AppError('One or more selected skills are not active in the master service catalogue.', 400);
    worker.skills = validSkills.map((skill) => skill._id);
  }
  if (req.body.location !== undefined) worker.location = normalizeLocation(req.body.location);
  await worker.save();

  await worker.populate('skills', 'name category');
  res.json({ success: true, worker });
});

export const toggleAvailability = catchAsync(async (req, res) => {
  const worker = await Worker.findOne({ user: req.user._id });
  if (!worker) throw new AppError('Worker profile not found', 404);
  worker.availableForWork = !worker.availableForWork;
  await worker.save();
  res.json({ success: true, availableForWork: worker.availableForWork });
});

export const getNearbyWorkers = catchAsync(async (req, res) => {
  const lng = Number(req.query.lng);
  const lat = Number(req.query.lat);
  const radiusKm = Math.min(100, Math.max(1, Number(req.query.radiusKm) || 10));
  if (req.query.lng == null || req.query.lat == null || !Number.isFinite(lng) || !Number.isFinite(lat)
    || lng < -180 || lng > 180 || lat < -90 || lat > 90) {
    throw new AppError('Valid lng and lat are required to search nearby workers.', 400);
  }

  const workers = await Worker.find({
    availableForWork: true,
    location: {
      $near: {
        $geometry: { type: 'Point', coordinates: [lng, lat] },
        $maxDistance: radiusKm * 1000,
      },
    },
  })
    .limit(50)
    .populate('user', 'name phone avatar city')
    .populate('skills', 'name category');

  res.json({ success: true, count: workers.length, workers });
});


export const getMyApplications = catchAsync(async (req, res) => {
  const worker = await Worker.findOne({ user: req.user._id });
  if (!worker) throw new AppError('Worker profile not found', 404);
  const jobs = await JobPost.find({ applicants: worker._id })
    .populate('skills', 'name')
    .populate({ path: 'employer', select: 'companyName employerType' })
    .sort('-updatedAt');
  res.json({ success: true, count: jobs.length, applications: jobs });
});
