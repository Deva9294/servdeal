import Worker from '../models/Worker.js';
import JobPost from '../models/JobPost.js';
import Skill from '../models/Skill.js';
import Wallet from '../models/Wallet.js';
import { AppError } from '../utils/AppError.js';
import { catchAsync } from '../utils/catchAsync.js';
import { uploadToCloudinary } from '../utils/cloudinaryUpload.js';
import { hasAllowedImageSignature } from '../utils/imageSignature.js';
import { hasBankDestinationChanged } from '../utils/bankDetailsChanged.js';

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
    workingRadiusKm: Number(workingRadiusKm || 20),
    pendingLocation: normalizeLocation(location),
    locationVerificationStatus: 'pending',
    availableForWork: false,
  });

  await Wallet.findOneAndUpdate({ user: req.user._id }, { $setOnInsert: { user: req.user._id, role: 'worker', balance: 0, pendingBalance: 0, totalEarnings: 0, totalWithdrawn: 0 } }, { upsert: true, returnDocument: 'after' });
  res.status(201).json({ success: true, worker });
});

export const getMyWorkerProfile = catchAsync(async (req, res) => {
  const worker = await Worker.findOne({ user: req.user._id }).populate('skills', 'name category kind image');
  if (!worker) throw new AppError('Worker profile not found', 404);
  const completedWorkCount = await JobPost.countDocuments({ applicants: worker._id, status: 'completed' });
  const WalletTransaction = (await import('../models/WalletTransaction.js')).default;
  const [walletUser, transactions] = await Promise.all([Wallet.findOne({ user: req.user._id }).select('balance pendingBalance totalEarnings totalWithdrawn'), WalletTransaction.find({ user: req.user._id }).sort('-createdAt').limit(30).select('amount type status description createdAt transactionId')]);
  const safeWorker = worker.toObject();
  if (safeWorker.bankDetails?.accountNumber) safeWorker.bankDetails.accountNumber = '••••' + String(safeWorker.bankDetails.accountNumber).slice(-4);
  res.json({ success: true, worker: { ...safeWorker, completedWorkCount }, wallet: { balance: Number(walletUser?.balance || 0), pendingBalance: Number(walletUser?.pendingBalance || 0), totalEarnings: Number(walletUser?.totalEarnings || 0), totalWithdrawn: Number(walletUser?.totalWithdrawn || 0), transactions } });
});

export const updateMyWorkerProfile = catchAsync(async (req, res) => {
  const worker = await Worker.findOne({ user: req.user._id });
  if (!worker) throw new AppError('Worker profile not found', 404);

  const allowedFields = ['experienceYears', 'experienceSummary', 'experienceStartedAt', 'experienceProofUrls', 'workCategories', 'expectedDailyWage', 'expectedMonthlySalary', 'availabilityType', 'availability', 'workingRadiusKm', 'bio', 'profilePicture', 'address'];
  for (const field of allowedFields) {
    if (req.body[field] !== undefined) worker[field] = req.body[field];
  }
  if (req.body.experienceYears !== undefined && (!Number.isFinite(Number(req.body.experienceYears)) || Number(req.body.experienceYears) < 0 || Number(req.body.experienceYears) > 60)) throw new AppError('Experience must be between 0 and 60 years.', 400);
  if (req.body.experienceProofUrls !== undefined && (!Array.isArray(req.body.experienceProofUrls) || req.body.experienceProofUrls.length > 10)) throw new AppError('Up to 10 experience proof links are allowed.', 400);
  if (req.body.workingRadiusKm !== undefined && (!Number.isFinite(Number(req.body.workingRadiusKm)) || Number(req.body.workingRadiusKm) < 1 || Number(req.body.workingRadiusKm) > 20)) throw new AppError('Work travel range must be between 1 and 20 km.', 400);
  if (req.body.address !== undefined) { const address = req.body.address || {}; if (address.pincode && !/^\d{6}$/.test(String(address.pincode))) throw new AppError('Enter a valid 6-digit PIN code.', 400); worker.address = address; }
  if (req.body.kycDocuments !== undefined) { if (!Array.isArray(req.body.kycDocuments) || req.body.kycDocuments.length > 12) throw new AppError('Upload up to 12 KYC documents.', 400); worker.kycDocuments = req.body.kycDocuments.map((doc) => { if (!['aadhaar', 'pan', 'photo', 'address-proof', 'skill-certificate', 'other'].includes(doc.type) || typeof doc.url !== 'string' || !/^https:\/\//i.test(doc.url)) throw new AppError('Invalid KYC document details.', 400); return { type: doc.type, url: doc.url, lastFour: String(doc.lastFour || '').slice(-4), status: 'pending' }; }); worker.verificationStatus = 'pending'; }
  if (req.body.bankDetails !== undefined) {
    const bank = req.body.bankDetails || {};
    const currentBank = worker.bankDetails || {};
    const accountName = bank.accountName === undefined ? String(currentBank.accountName || '') : String(bank.accountName || '').trim();
    const accountNumber = String(bank.accountNumber || '').replace(/\s/g, '');
    const ifsc = bank.ifsc === undefined ? String(currentBank.ifsc || '').trim().toUpperCase() : String(bank.ifsc || '').trim().toUpperCase();
    const upiId = bank.upiId === undefined ? String(currentBank.upiId || '').trim() : String(bank.upiId || '').trim();
    if (accountName.length > 100) throw new AppError('Invalid bank account holder name.', 400);
    if (accountNumber && !/^\d{9,18}$/.test(accountNumber)) throw new AppError('Bank account number must contain 9 to 18 digits.', 400);
    if (ifsc && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc)) throw new AppError('Enter a valid IFSC code.', 400);
    if (upiId && !/^[\w.-]{2,256}@[\w.-]{2,64}$/.test(upiId)) throw new AppError('Enter a valid UPI ID.', 400);
    const destinationChanged = hasBankDestinationChanged(currentBank, { accountName, accountNumber, ifsc, upiId });
    if (bank.accountName !== undefined) worker.bankDetails.accountName = accountName;
    if (accountNumber) worker.bankDetails.accountNumber = accountNumber;
    if (bank.ifsc !== undefined) worker.bankDetails.ifsc = ifsc;
    if (bank.upiId !== undefined) worker.bankDetails.upiId = upiId;
    if (destinationChanged) worker.bankDetails.verificationStatus = 'pending';
  }
  if (req.body.skills !== undefined) {
    if (!Array.isArray(req.body.skills)) throw new AppError('Skills must be an array.', 400);
    const uniqueSkills = [...new Set(req.body.skills.map((value) => String(value)))];
    const validSkills = await Skill.find({ _id: { $in: uniqueSkills }, isActive: true }).select('_id');
    if (validSkills.length !== uniqueSkills.length) throw new AppError('One or more selected skills are not active in the master service catalogue.', 400);
    worker.skills = validSkills.map((skill) => skill._id);
  }
  if (req.body.location !== undefined) {
    worker.pendingLocation = normalizeLocation(req.body.location);
    worker.locationVerificationStatus = 'pending';
    worker.locationVerifiedAt = null;
    worker.locationVerifiedBy = null;
    worker.location = undefined;
    worker.liveLocation = undefined;
    worker.lastOnlineAt = null;
    worker.availableForWork = false;
    worker.locationUpdatedAt = new Date();
  }
  await worker.save();

  await worker.populate('skills', 'name category kind image');
  const safeWorker = worker.toObject();
  if (safeWorker.bankDetails?.accountNumber) safeWorker.bankDetails.accountNumber = '••••' + String(safeWorker.bankDetails.accountNumber).slice(-4);
  res.json({ success: true, worker: safeWorker });
});

export const toggleAvailability = catchAsync(async (req, res) => {
  const worker = await Worker.findOne({ user: req.user._id });
  if (!worker) throw new AppError('Worker profile not found', 404);
  if (!worker.availableForWork && worker.verificationStatus !== 'verified') throw new AppError('Complete Worker KYC and wait for Admin verification before going online.', 403);
  if (!worker.availableForWork && worker.locationVerificationStatus !== 'verified') throw new AppError('Submit your GPS location and wait for Admin location approval before going online.', 403);
  if (!worker.availableForWork && !worker.location?.coordinates?.length) throw new AppError('Your approved GPS location is missing. Submit it again for Admin approval.', 403);
  worker.availableForWork = !worker.availableForWork;
  if (worker.availableForWork) { worker.lastOnlineAt = new Date(); worker.liveLocation = worker.location; }
  await worker.save();
  res.json({ success: true, availableForWork: worker.availableForWork });
});

export const heartbeatWorkerLocation = catchAsync(async (req, res) => {
  const worker = await Worker.findOne({ user: req.user._id });
  if (!worker) throw new AppError('Worker profile not found.', 404);
  if (!worker.availableForWork || worker.verificationStatus !== 'verified' || worker.locationVerificationStatus !== 'verified') {
    throw new AppError('Only an approved online worker can share live location.', 403);
  }
  const liveLocation = normalizeLocation(req.body.location);
  worker.liveLocation = liveLocation;
  worker.lastOnlineAt = new Date();
  await worker.save();
  res.json({ success: true, lastSeenAt: worker.lastOnlineAt });
});

export const getNearbyWorkers = catchAsync(async (req, res) => {
  const lng = Number(req.query.lng);
  const lat = Number(req.query.lat);
  const radiusKm = Math.min(20, Math.max(1, Number(req.query.radiusKm) || 20));
  if (req.query.lng == null || req.query.lat == null || !Number.isFinite(lng) || !Number.isFinite(lat)
    || lng < -180 || lng > 180 || lat < -90 || lat > 90 || (lng === 0 && lat === 0)) {
    throw new AppError('Valid customer GPS coordinates are required to search nearby workers.', 400);
  }
  const onlineSince = new Date(Date.now() - 5 * 60 * 1000);
  const filter = {
    availableForWork: true,
    verificationStatus: 'verified',
    locationVerificationStatus: 'verified',
    lastOnlineAt: { $gte: onlineSince },
    liveLocation: {
      $near: {
        $geometry: { type: 'Point', coordinates: [lng, lat] },
        $maxDistance: radiusKm * 1000,
      },
    },
  };
  if (req.query.skillId) {
    if (!/^[a-f\d]{24}$/i.test(String(req.query.skillId))) throw new AppError('Select a valid worker skill.', 400);
    filter.skills = req.query.skillId;
  }
  const workers = await Worker.find(filter)
    .select('user skills experienceYears experienceSummary completedWorkCount bio profilePicture expectedDailyWage expectedMonthlySalary availabilityType availableForWork workingRadiusKm liveLocation ratingAvg ratingCount trustScore verificationStatus locationVerificationStatus lastOnlineAt')
    .limit(50)
    .populate('user', 'name avatar city')
    .populate('skills', 'name category kind image');
  const safeWorkers = workers.map((worker) => {
    const coordinates = worker.liveLocation?.coordinates || [];
    const [workerLng, workerLat] = coordinates.map(Number);
    const toRad = (value) => value * Math.PI / 180;
    const dLat = toRad(workerLat - lat);
    const dLng = toRad(workerLng - lng);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat)) * Math.cos(toRad(workerLat)) * Math.sin(dLng / 2) ** 2;
    const distanceKm = 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
    const workerRadius = Math.min(radiusKm, Math.max(1, Number(worker.workingRadiusKm) || 20));
    if (distanceKm > workerRadius) return null;
    const safe = worker.toObject();
    delete safe.liveLocation;
    return { ...safe, distanceKm: Math.round(distanceKm * 10) / 10, mapLocation: { lat: Number(workerLat.toFixed(2)), lng: Number(workerLng.toFixed(2)), precision: 'approximate' }, online: true };
  }).filter(Boolean);
  res.json({ success: true, count: safeWorkers.length, radiusKm, onlineWindowMinutes: 5, workers: safeWorkers });
});

export const getMyApplications = catchAsync(async (req, res) => {
  const worker = await Worker.findOne({ user: req.user._id });
  if (!worker) throw new AppError('Worker profile not found', 404);
  const jobs = await JobPost.find({ applicants: worker._id })
    .populate('skills', 'name')
    .populate({ path: 'employer', select: 'companyName employerType' })
    .select('title description city status workType paymentType budgetMin budgetMax applicants acceptedApplicants rejectedApplicants createdAt updatedAt employer skills')
    .sort('-updatedAt');
  const applications = jobs.map((job) => {
    const accepted = (job.acceptedApplicants || []).some((id) => String(id) === String(worker._id));
    const rejected = (job.rejectedApplicants || []).some((id) => String(id) === String(worker._id));
    return {
      ...job.toObject(),
      applicationStatus: accepted ? 'accepted' : rejected ? 'rejected' : 'pending',
    };
  });
  res.json({ success: true, count: applications.length, applications });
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


export const uploadWorkerDocument = catchAsync(async (req, res) => {
  if (!req.file) throw new AppError('Choose a document to upload.', 400);
  const type = String(req.body.type || '');
  if (!['aadhaar', 'pan', 'photo', 'address-proof', 'skill-certificate', 'other'].includes(type)) throw new AppError('Invalid document type.', 400);
  const isPdf = req.file.mimetype === 'application/pdf' && req.file.buffer.subarray(0, 5).toString() === '%PDF-';
  const isImage = hasAllowedImageSignature(req.file.buffer, req.file.mimetype);
  if (!isPdf && !isImage) throw new AppError('Only valid PDF, JPG, PNG or WEBP documents are accepted.', 400);
  const worker = await Worker.findOne({ user: req.user._id });
  if (!worker) throw new AppError('Worker profile not found', 404);
  const result = await uploadToCloudinary(req.file.buffer, 'workers/' + req.user._id + '/kyc/' + type);
  worker.kycDocuments = (worker.kycDocuments || []).filter((doc) => doc.type !== type);
  worker.kycDocuments.push({ type, url: result.secure_url, status: 'pending', uploadedAt: new Date() });
  worker.verificationStatus = 'pending';
  await worker.save();
  res.status(201).json({ success: true, document: { type, url: result.secure_url, status: 'pending' } });
});


export const getWorkerEarnings = catchAsync(async (req, res) => {
  const worker = await Worker.findOne({ user: req.user._id });
  if (!worker) throw new AppError('Worker profile not found', 404);
  const WalletTransaction = (await import('../models/WalletTransaction.js')).default;
  const [wallet, transactions] = await Promise.all([
    Wallet.findOne({ user: req.user._id }).select('balance pendingBalance totalEarnings totalWithdrawn'),
    WalletTransaction.find({ user: req.user._id, status: 'success' }).sort('-createdAt').limit(100).lean(),
  ]);
  const credits = transactions.filter((tx) => ['credit', 'refund'].includes(tx.type));
  const total = credits.reduce((sum, tx) => sum + Number(tx.amount || 0), 0);
  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startWeek = new Date(startToday);
  startWeek.setDate(startWeek.getDate() - ((startWeek.getDay() + 6) % 7));
  const startMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const sumSince = (start) => credits.filter((tx) => new Date(tx.createdAt) >= start).reduce((sum, tx) => sum + Number(tx.amount || 0), 0);
  res.json({
    success: true,
    walletBalance: Number(wallet?.balance || 0),
    earnings: { total, today: sumSince(startToday), thisWeek: sumSince(startWeek), thisMonth: sumSince(startMonth) },
    transactions: transactions.map((tx) => ({ _id: String(tx._id), transactionId: tx.transactionId, description: tx.description, date: tx.createdAt, amount: tx.amount, type: tx.type, status: tx.status })),
  });
});
