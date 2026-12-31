import Employer from '../models/Employer.js';
import JobPost from '../models/JobPost.js';
import Worker from '../models/Worker.js';
import Notification from '../models/Notification.js';
import { AppError } from '../utils/AppError.js';
import { catchAsync } from '../utils/catchAsync.js';

export const createJobPost = catchAsync(async (req, res) => {
  const employer = await Employer.findOne({ user: req.user._id });
  if (!employer) throw new AppError('Employer profile not found', 404);

  const title = String(req.body.title || '').trim();
  const budgetMin = Number(req.body.budgetMin ?? 0);
  const budgetMax = Number(req.body.budgetMax ?? 0);
  const workerCount = Number(req.body.workerCount ?? 1);
  if (!title || title.length > 120) throw new AppError('Enter a job title up to 120 characters.', 400);
  if (!Number.isFinite(budgetMin) || !Number.isFinite(budgetMax) || budgetMin < 0 || budgetMax < budgetMin || budgetMax > 10000000) {
    throw new AppError('Enter a valid job budget range.', 400);
  }
  if (!Number.isInteger(workerCount) || workerCount < 1 || workerCount > 100) {
    throw new AppError('Worker count must be between 1 and 100.', 400);
  }
  const workType = ['one-time', 'daily', 'contract', 'full-time', 'part-time', 'urgent'].includes(req.body.workType)
    ? req.body.workType : 'one-time';
  const paymentType = ['daily', 'weekly', 'monthly', 'per-task', 'hourly'].includes(req.body.paymentType)
    ? req.body.paymentType : 'daily';
  const skills = Array.isArray(req.body.skills) ? [...new Set(req.body.skills.map((id) => String(id)))] : [];

  const job = await JobPost.create({
    employer: employer._id,
    title,
    description: String(req.body.description || '').trim().slice(0, 3000),
    skills,
    workType,
    paymentType,
    budgetMin,
    budgetMax,
    workerCount,
    city: String(req.body.city || '').trim().slice(0, 100),
    location: req.body.location,
  });

  res.status(201).json({ success: true, job });
});

export const listJobPosts = catchAsync(async (req, res) => {
  const { lng, lat, radiusKm = 20, status = 'open' } = req.query;

  const query = { status };
  if (lng && lat) {
    query.location = {
      $near: {
        $geometry: { type: 'Point', coordinates: [Number(lng), Number(lat)] },
        $maxDistance: Number(radiusKm) * 1000,
      },
    };
  }

  const jobs = await JobPost.find(query)
    .sort({ createdAt: -1 })
    .limit(100)
    .populate({
      path: 'employer',
      populate: { path: 'user', select: 'name phone city' },
    })
    .populate('skills', 'name category');

  res.json({ success: true, count: jobs.length, jobs });
});

export const getMyPostedJobs = catchAsync(async (req, res) => {
  const employer = await Employer.findOne({ user: req.user._id });
  if (!employer) throw new AppError('Employer profile not found', 404);

  const jobs = await JobPost.find({ employer: employer._id })
    .sort({ createdAt: -1 })
    .populate('skills', 'name category')
    .populate({
      path: 'applicants',
      select: 'user skills ratingAvg experienceYears expectedDailyWage profilePicture',
      populate: [
        { path: 'user', select: 'name phone city avatar' },
        { path: 'skills', select: 'name' },
      ],
    })
    .populate('acceptedApplicants', 'user')
    .populate('rejectedApplicants', 'user');

  res.json({ success: true, count: jobs.length, jobs });
});

export const updateApplicantStatus = catchAsync(async (req, res) => {
  const employer = await Employer.findOne({ user: req.user._id });
  if (!employer) throw new AppError('Employer profile not found', 404);

  const job = await JobPost.findOne({ _id: req.params.id, employer: employer._id });
  if (!job) throw new AppError('Job not found in your employer account.', 404);

  const worker = await Worker.findById(req.params.workerId).populate('user', 'name');
  if (!worker || !job.applicants.some((id) => String(id) === String(worker._id))) {
    throw new AppError('This worker has not applied to your job.', 404);
  }

  const action = String(req.body.action || '').toLowerCase();
  if (!['accept', 'reject'].includes(action)) {
    throw new AppError('Choose accept or reject for this application.', 400);
  }

  const accepted = (job.acceptedApplicants || []).some((id) => String(id) === String(worker._id));
  const rejected = (job.rejectedApplicants || []).some((id) => String(id) === String(worker._id));
  if (action === 'accept') {
    if (accepted) return res.json({ success: true, job, message: 'Worker is already accepted.' });
    if (rejected) job.rejectedApplicants = job.rejectedApplicants.filter((id) => String(id) !== String(worker._id));
    if ((job.acceptedApplicants || []).length >= Number(job.workerCount || 1)) {
      throw new AppError('You have already selected the required number of workers for this job.', 409);
    }
    job.acceptedApplicants.push(worker._id);
    if (job.acceptedApplicants.length >= Number(job.workerCount || 1)) job.status = 'in-progress';
  } else {
    if (accepted) throw new AppError('An accepted worker cannot be rejected. Update the job or contact support.', 409);
    if (!rejected) job.rejectedApplicants.push(worker._id);
  }
  await job.save();

  const title = action === 'accept' ? 'Job application accepted' : 'Job application update';
  const message = action === 'accept'
    ? 'Your application for “' + job.title + '” was accepted. Contact the employer for next steps.'
    : 'Your application for “' + job.title + '” was not selected this time.';
  if (worker.user?._id) {
    await Notification.create({
      user: worker.user._id,
      title,
      message,
      type: 'job_alert',
      link: '/worker/bookings',
      metadata: { jobId: String(job._id), employerId: String(employer._id), action },
    });
    req.app.get('io')?.to('user:' + worker.user._id).emit('notification', {
      title, message, type: 'job_alert',
    });
  }

  res.json({ success: true, job, action });
});

export const applyToJob = catchAsync(async (req, res) => {
  const worker = await Worker.findOne({ user: req.user._id });
  if (!worker) throw new AppError('Worker profile not found', 404);

  const job = await JobPost.findById(req.params.id);
  if (!job) throw new AppError('Job not found', 404);
  if (job.status !== 'open') throw new AppError('Job is not open for applications', 400);

  const alreadyApplied = job.applicants.some((id) => id.toString() === worker._id.toString());
  if (!alreadyApplied) {
    job.applicants.push(worker._id);
    await job.save();

    const employer = await Employer.findById(job.employer).select('user');
    if (employer?.user) {
      const workerUser = await Worker.findById(worker._id).populate('user', 'name');
      const workerName = workerUser?.user?.name || 'A worker';
      const title = 'New job application';
      const message = `${workerName} applied for “${job.title}”.`;
      await Notification.create({
        user: employer.user,
        title,
        message,
        type: 'job_alert',
        link: '/employer',
        metadata: { jobId: String(job._id), workerId: String(worker._id) },
      });
      req.app.get('io')?.to(`user:${employer.user}`).emit('notification', {
        title,
        message,
        type: 'job_alert',
      });
    }
  }

  res.json({ success: true, message: alreadyApplied ? 'You have already applied for this job' : 'Applied successfully', alreadyApplied });
});


