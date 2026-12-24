import mongoose from 'mongoose';
import Employer from '../models/Employer.js';
import JobPost from '../models/JobPost.js';
import Worker from '../models/Worker.js';
import Skill from '../models/Skill.js';
import { AppError } from '../utils/AppError.js';
import { catchAsync } from '../utils/catchAsync.js';

const normalizeJobLocation = (location) => {
  const coordinates = location?.coordinates;
  if (!Array.isArray(coordinates) || coordinates.length !== 2) {
    throw new AppError('A valid GPS location is required to post a nearby job.', 400);
  }
  const [lng, lat] = coordinates.map(Number);
  if (!Number.isFinite(lng) || !Number.isFinite(lat) || lng < -180 || lng > 180 || lat < -90 || lat > 90 || (lng === 0 && lat === 0)) {
    throw new AppError('A valid GPS location is required.', 400);
  }
  return { type: 'Point', coordinates: [lng, lat] };
};

export const createJobPost = catchAsync(async (req, res) => {
  const employer = await Employer.findOne({ user: req.user._id });
  if (!employer) throw new AppError('Employer profile not found', 404);

  const title = String(req.body.title || '').trim().slice(0, 120);
  const description = String(req.body.description || '').trim().slice(0, 3000);
  const city = String(req.body.city || '').trim().slice(0, 100);
  const budgetMin = Number(req.body.budgetMin ?? 0);
  const budgetMax = Number(req.body.budgetMax ?? 0);
  const workerCount = Number(req.body.workerCount ?? 1);
  const paymentType = req.body.paymentType || 'daily';
  const workType = req.body.workType || 'one-time';
  const allowedPaymentTypes = ['daily', 'weekly', 'monthly', 'per-task', 'hourly'];
  const allowedWorkTypes = ['one-time', 'daily', 'contract', 'full-time', 'part-time', 'urgent'];

  if (!title || !city) throw new AppError('Job title and city are required.', 400);
  if (!Number.isFinite(budgetMin) || !Number.isFinite(budgetMax) || budgetMin < 0 || budgetMax < budgetMin) {
    throw new AppError('Enter a valid job budget range.', 400);
  }
  if (!Number.isInteger(workerCount) || workerCount < 1 || workerCount > 500) {
    throw new AppError('Worker count must be between 1 and 500.', 400);
  }
  if (!allowedPaymentTypes.includes(paymentType) || !allowedWorkTypes.includes(workType)) {
    throw new AppError('Choose a valid work type and payment type.', 400);
  }

  const requestedSkills = Array.isArray(req.body.skills) ? [...new Set(req.body.skills.map(String))] : [];
  if (requestedSkills.some((id) => !mongoose.isValidObjectId(id))) throw new AppError('One or more skills are invalid.', 400);
  const skills = requestedSkills.length
    ? await Skill.find({ _id: { $in: requestedSkills }, isActive: true }).select('_id')
    : [];
  if (skills.length !== requestedSkills.length) throw new AppError('One or more selected skills are not active.', 400);

  const job = await JobPost.create({
    employer: employer._id,
    title,
    description,
    skills: skills.map((skill) => skill._id),
    paymentType,
    workType,
    budgetMin,
    budgetMax,
    workerCount,
    city,
    location: normalizeJobLocation(req.body.location),
  });

  res.status(201).json({ success: true, job });
});

export const listJobPosts = catchAsync(async (req, res) => {
  const { lng, lat, radiusKm = 20, status = 'open' } = req.query;
  if (!['open', 'in-progress', 'completed', 'cancelled'].includes(status)) {
    throw new AppError('Invalid job status.', 400);
  }
  const query = { status };
  if (lng != null || lat != null) {
    const longitude = Number(lng), latitude = Number(lat), radius = Number(radiusKm);
    if (lng == null || lat == null || !Number.isFinite(longitude) || !Number.isFinite(latitude)
      || longitude < -180 || longitude > 180 || latitude < -90 || latitude > 90
      || !Number.isFinite(radius) || radius < 1 || radius > 100) {
      throw new AppError('Valid coordinates and a radius from 1 to 100 km are required.', 400);
    }
    query.location = {
      $near: {
        $geometry: { type: 'Point', coordinates: [longitude, latitude] },
        $maxDistance: radius * 1000,
      },
    };
  }

  const jobs = await JobPost.find(query)
    .sort({ createdAt: -1 })
    .limit(100)
    .populate({ path: 'employer', populate: { path: 'user', select: 'name phone city' } })
    .populate('skills', 'name category');

  res.json({ success: true, count: jobs.length, jobs });
});

export const getMyPostedJobs = catchAsync(async (req, res) => {
  const employer = await Employer.findOne({ user: req.user._id });
  if (!employer) throw new AppError('Employer profile not found', 404);

  const jobs = await JobPost.find({ employer: employer._id })
    .sort({ createdAt: -1 })
    .populate('skills', 'name category')
    .populate({ path: 'applicants', select: 'experienceYears expectedDailyWage ratingAvg', populate: { path: 'user', select: 'name phone city avatar' } })
    .populate({ path: 'hiredWorkers', select: 'experienceYears expectedDailyWage ratingAvg', populate: { path: 'user', select: 'name phone city avatar' } });

  res.json({ success: true, count: jobs.length, jobs });
});

export const applyToJob = catchAsync(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw new AppError('Invalid job ID.', 400);
  const worker = await Worker.findOne({ user: req.user._id });
  if (!worker) throw new AppError('Worker profile not found', 404);

  const job = await JobPost.findOneAndUpdate(
    { _id: req.params.id, status: 'open', applicants: { $ne: worker._id } },
    { $addToSet: { applicants: worker._id } },
    { returnDocument: 'after' }
  );
  if (!job) {
    const existing = await JobPost.findById(req.params.id).select('status applicants');
    if (!existing) throw new AppError('Job not found', 404);
    if (existing.status !== 'open') throw new AppError('Job is not open for applications', 409);
    return res.json({ success: true, message: 'You have already applied to this job.' });
  }

  res.json({ success: true, message: 'Applied successfully' });
});

export const hireWorker = catchAsync(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id) || !mongoose.isValidObjectId(req.params.workerId)) {
    throw new AppError('Invalid job or worker ID.', 400);
  }
  const employer = await Employer.findOne({ user: req.user._id });
  if (!employer) throw new AppError('Employer profile not found.', 404);
  const worker = await Worker.findById(req.params.workerId).select('_id');
  if (!worker) throw new AppError('Worker not found.', 404);

  const job = await JobPost.findOneAndUpdate(
    {
      _id: req.params.id,
      employer: employer._id,
      status: { $in: ['open', 'in-progress'] },
      applicants: worker._id,
      hiredWorkers: { $ne: worker._id },
      $expr: { $lt: [{ $size: { $ifNull: ['$hiredWorkers', []] } }, '$workerCount'] },
    },
    { $addToSet: { hiredWorkers: worker._id } },
    { returnDocument: 'after' }
  );
  if (!job) {
    const owned = await JobPost.findOne({ _id: req.params.id, employer: employer._id });
    if (!owned) throw new AppError('Job not found for this employer.', 404);
    if ((owned.hiredWorkers || []).some((id) => String(id) === String(worker._id))) {
      throw new AppError('This worker has already been hired for this job.', 409);
    }
    throw new AppError('Worker must have applied, and the job must have an available hiring slot.', 409);
  }

  if (job.hiredWorkers.length >= job.workerCount) {
    await JobPost.updateOne({ _id: job._id, status: { $in: ['open', 'in-progress'] } }, { $set: { status: 'in-progress' } });
  }
  res.json({ success: true, message: 'Worker hired successfully.', job });
});
