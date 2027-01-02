import mongoose from 'mongoose';
import WorkerHireRequest from '../models/WorkerHireRequest.js';
import Worker from '../models/Worker.js';
import Skill from '../models/Skill.js';
import Notification from '../models/Notification.js';
import { AppError } from '../utils/AppError.js';
import { catchAsync } from '../utils/catchAsync.js';

const validCoordinates = (value) => Array.isArray(value) && value.length === 2
  && Number.isFinite(Number(value[0])) && Number.isFinite(Number(value[1]))
  && Number(value[0]) >= -180 && Number(value[0]) <= 180
  && Number(value[1]) >= -90 && Number(value[1]) <= 90
  && !(Number(value[0]) === 0 && Number(value[1]) === 0);

const notifyUser = async (req, userId, title, message, metadata, link = '/dashboard/worker-requests') => {
  await Notification.create({ user: userId, title, message, type: 'job_alert', link, metadata });
  req.app.get('io')?.to('user:' + userId).emit('notification', { title, message, type: 'job_alert' });
};

export const createWorkerHireRequest = catchAsync(async (req, res) => {
  const workerId = String(req.body.workerId || '');
  const skillId = String(req.body.skillId || '');
  const title = String(req.body.title || '').trim();
  const description = String(req.body.description || '').trim();
  const workType = ['one-time', 'daily', 'weekly', 'monthly', 'part-time', 'full-time'].includes(req.body.workType) ? req.body.workType : 'one-time';
  const budget = Number(req.body.budget || 0);
  const coordinates = req.body.location?.coordinates;
  if (!mongoose.isValidObjectId(workerId) || !mongoose.isValidObjectId(skillId)) throw new AppError('Select a valid worker and skill.', 400);
  if (!title || title.length > 120 || description.length > 2000) throw new AppError('Enter a work title and a description under 2,000 characters.', 400);
  if (!Number.isFinite(budget) || budget < 0 || budget > 10000000) throw new AppError('Enter a valid budget.', 400);
  if (!validCoordinates(coordinates)) throw new AppError('Allow location access and share a valid work location.', 400);
  const [worker, skill] = await Promise.all([
    Worker.findOne({
      _id: workerId,
      availableForWork: true,
      verificationStatus: 'verified',
      locationVerificationStatus: 'verified',
      lastOnlineAt: { $gte: new Date(Date.now() - 5 * 60 * 1000) },
    }).select('user skills workingRadiusKm location liveLocation'),
    Skill.findOne({ _id: skillId, kind: 'worker', isActive: true }).select('_id name'),
  ]);
  if (!worker) throw new AppError('This worker is not currently available or verified.', 409);
  if (!worker.skills.some((id) => String(id) === skillId)) throw new AppError('This worker has not listed the selected skill.', 409);
  const workerCoordinates = worker.liveLocation?.coordinates || worker.location?.coordinates;
  if (!validCoordinates(workerCoordinates)) throw new AppError('Worker location is not available yet.', 409);
  const [workerLng, workerLat] = workerCoordinates.map(Number);
  const [customerLng, customerLat] = coordinates.map(Number);
  const toRad = (value) => value * Math.PI / 180;
  const dLat = toRad(workerLat - customerLat);
  const dLng = toRad(workerLng - customerLng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(customerLat)) * Math.cos(toRad(workerLat)) * Math.sin(dLng / 2) ** 2;
  const distanceKm = 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  const radiusKm = Math.min(20, Math.max(1, Number(worker.workingRadiusKm) || 20));
  if (!Number.isFinite(distanceKm) || distanceKm > radiusKm) throw new AppError('This worker is outside their working radius.', 409);
  const pending = await WorkerHireRequest.exists({ customer: req.user._id, worker: worker._id, status: 'pending' });
  if (pending) throw new AppError('You already have a pending request for this worker.', 409);
  const request = await WorkerHireRequest.create({
    customer: req.user._id, worker: worker._id, skill: skill._id, title, description, workType, budget,
    city: String(req.body.city || '').trim().slice(0, 100),
    location: { type: 'Point', coordinates: [customerLng, customerLat] },
  });
  await notifyUser(req, worker.user, 'New work request', 'A customer invited you for: ' + title, { hireRequestId: String(request._id) }, '/worker/requests');
  res.status(201).json({ success: true, request: { _id: request._id, title: request.title, status: request.status }, message: 'Work request sent to the worker.' });
});

export const getCustomerWorkerHireRequests = catchAsync(async (req, res) => {
  const requests = await WorkerHireRequest.find({ customer: req.user._id })
    .populate({ path: 'worker', select: 'user profilePicture experienceYears expectedDailyWage ratingAvg ratingCount', populate: { path: 'user', select: 'name avatar city phone' } })
    .populate('skill', 'name category')
    .sort('-createdAt').limit(100).lean();
  const safeRequests = requests.map((request) => {
    if (request.status !== 'accepted' && request.worker?.user) delete request.worker.user.phone;
    return request;
  });
  res.json({ success: true, count: safeRequests.length, requests: safeRequests });
});

export const getWorkerHireInbox = catchAsync(async (req, res) => {
  const worker = await Worker.findOne({ user: req.user._id }).select('_id');
  if (!worker) throw new AppError('Worker profile not found.', 404);
  const requests = await WorkerHireRequest.find({ worker: worker._id })
    .populate('customer', 'name avatar city phone')
    .populate('skill', 'name category')
    .sort('-createdAt').limit(100).lean();
  const safeRequests = requests.map((request) => {
    if (request.status !== 'accepted') {
      if (request.customer) delete request.customer.phone;
      delete request.location;
    }
    return request;
  });
  res.json({ success: true, count: safeRequests.length, requests: safeRequests });
});

export const respondToWorkerHireRequest = catchAsync(async (req, res) => {
  const worker = await Worker.findOne({ user: req.user._id }).select('_id');
  if (!worker) throw new AppError('Worker profile not found.', 404);
  const action = String(req.body.action || '').toLowerCase();
  if (!['accept', 'decline'].includes(action)) throw new AppError('Choose accept or decline.', 400);
  const status = action === 'accept' ? 'accepted' : 'declined';
  const request = await WorkerHireRequest.findOneAndUpdate(
    { _id: req.params.id, worker: worker._id, status: 'pending' },
    { $set: { status, respondedAt: new Date() } },
    { new: true }
  ).populate('customer', 'name');
  if (!request) throw new AppError('This request is no longer pending.', 409);
  const title = action === 'accept' ? 'Worker accepted your request' : 'Worker declined your request';
  const message = action === 'accept' ? 'Your worker request for “' + request.title + '” was accepted. Contact details are now available in your request.' : 'Your worker request for “' + request.title + '” was declined.';
  await notifyUser(req, request.customer._id, title, message, { hireRequestId: String(request._id), status });
  res.json({ success: true, status: request.status });
});

export const cancelWorkerHireRequest = catchAsync(async (req, res) => {
  const request = await WorkerHireRequest.findOneAndUpdate(
    { _id: req.params.id, customer: req.user._id, status: 'pending' },
    { $set: { status: 'cancelled' } },
    { new: true }
  );
  if (!request) throw new AppError('Only a pending request can be cancelled.', 409);
  await notifyUser(req, request.worker, 'Work request cancelled', 'The customer cancelled: ' + request.title, { hireRequestId: String(request._id), status: 'cancelled' }, '/worker/requests');
  res.json({ success: true, status: request.status });
});
