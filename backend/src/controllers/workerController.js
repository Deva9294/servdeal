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
  const worker = await Worker.findOne({ user: req.user._id }).populate('skills', 'name category kind');
  if (!worker) throw new AppError('Worker profile not found', 404);
  const completedWorkCount = await JobPost.countDocuments({ applicants: worker._id, status: 'completed' });
  res.json({ success: true, worker: { ...worker.toObject(), completedWorkCount } });
});

export const updateMyWorkerProfile = catchAsync(async (req, res) => {
  const worker = await Worker.findOne({ user: req.user._id });
  if (!worker) throw new AppError('Worker profile not found', 404);

  const allowedFields = ['experienceYears', 'experienceSummary', 'experienceStartedAt', 'experienceProofUrls', 'workCategories', 'expectedDailyWage', 'expectedMonthlySalary', 'availabilityType', 'availableForWork', 'availability', 'workingRadiusKm', 'bio'];
  for (const field of allowedFields) {
    if (req.body[field] !== undefined) worker[field] = req.body[field];
  }
  if (req.body.experienceYears !== undefined && (!Number.isFinite(Number(req.body.experienceYears)) || Number(req.body.experienceYears) < 0 || Number(req.body.experienceYears) > 60)) throw new AppError('Experience must be between 0 and 60 years.', 400);\n  if (req.body.experienceProofUrls !== undefined && (!Array.isArray(req.body.experienceProofUrls) || req.body.experienceProofUrls.length > 10)) throw new AppError('Up to 10 experience proof links are allowed.', 400);\n  if (req.body.skills !== undefined) {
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


const escapeHtml = (value = '') => String(value).replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);

export const downloadExperienceCertificate = catchAsync(async (req, res) => {
  const allowedMonths = { '6-months': 6, '1-year': 12, '5-years': 60, '10-years': 120 };
  const period = String(req.params.period || '');
  const requiredMonths = allowedMonths[period];
  if (!requiredMonths) throw new AppError('Select a supported certificate period.', 400);
  const worker = await Worker.findOne({ user: req.user._id }).populate('user', 'name').populate('skills', 'name category');
  if (!worker) throw new AppError('Worker profile not found', 404);
  const declaredMonths = Math.floor(Number(worker.experienceYears || 0) * 12);
  if (declaredMonths < requiredMonths) throw new AppError('Your declared experience does not yet meet this certificate period.', 400);
  const completedWorkCount = await JobPost.countDocuments({ applicants: worker._id, status: 'completed' });
  const skills = (worker.skills || []).map((skill) => escapeHtml(skill.name)).join(' • ') || 'Not specified';
  const name = escapeHtml(worker.user?.name || 'ServDeal Worker');
  const periodLabel = { '6-months': '6 Months', '1-year': '1 Year', '5-years': '5 Years', '10-years': '10 Years' }[period];
  const certificateId = 'SD-WEXP-' + String(worker._id).slice(-8).toUpperCase() + '-' + period.toUpperCase();
  const issuedAt = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'long', year: 'numeric' });
  const proofLabel = worker.experienceProofStatus === 'verified' ? 'Platform verified' : 'Worker-declared experience (document verification pending)';
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>ServDeal Worker Experience Certificate</title><style>body{font-family:Arial,sans-serif;background:#f3f5f9;padding:28px;color:#0b1f4d}.certificate{max-width:900px;margin:auto;background:#fff;border:10px double #0b1f4d;padding:54px;text-align:center}.brand{color:#ff7a00;font-size:30px;font-weight:800}.sub{letter-spacing:3px;color:#526078}.name{font-size:38px;margin:28px 0 12px}.period{font-size:26px;color:#ff7a00}.details{margin:30px auto;text-align:left;line-height:1.9;max-width:680px}.note{font-size:12px;color:#5c6678;border-top:1px solid #ddd;padding-top:18px}@media print{body{background:#fff;padding:0}.certificate{border:10px double #0b1f4d;min-height:80vh}}</style></head><body><main class="certificate"><div class="brand">ServDeal</div><div class="sub">FIXING PROBLEMS, DELIVERING TRUST</div><h1>WORK EXPERIENCE RECORD</h1><p>This document records the worker profile information available on ServDeal.</p><div class="name">${name}</div><div class="period">${periodLabel} Experience</div><section class="details"><p><b>Work skills:</b> ${skills}</p><p><b>Experience stated in profile:</b> ${Number(worker.experienceYears || 0)} year(s)</p><p><b>Completed jobs recorded on ServDeal:</b> ${completedWorkCount}</p><p><b>Verification status:</b> ${escapeHtml(proofLabel)}</p><p><b>Certificate ID:</b> ${certificateId}</p><p><b>Issue date:</b> ${issuedAt}</p></section><p class="note">This is a platform-generated experience record, not a government qualification or trade licence. Unless marked platform verified, experience duration is self-declared by the worker and should be independently checked by the recipient. Completed-job count reflects records available on ServDeal at issue time.</p><button onclick="window.print()">Print / Save as PDF</button></main></body></html>`;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="servdeal-experience-${period}.html"`);
  res.send(html);
});
