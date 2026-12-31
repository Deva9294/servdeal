import WorkerCard from '../models/WorkerCard.js';
import Worker from '../models/Worker.js';
import User from '../models/User.js';
import { AppError } from '../utils/AppError.js';
import { catchAsync } from '../utils/catchAsync.js';

const generateCardId = () => `SD${Date.now().toString(36).toUpperCase()}${Math.random().toString(36).slice(2, 5).toUpperCase()}`;

export const createCard = catchAsync(async (req, res) => {
  const worker = await Worker.findOne({ user: req.user._id }).populate('skills', 'name');
  if (!worker) throw new AppError('Worker profile not found', 404);

  // WorkerCard.worker references the Worker document, not the User document.
  const existing = await WorkerCard.findOne({ worker: worker._id });
  if (existing) throw new AppError('Worker card already exists', 409);

  const user = await User.findById(req.user._id);

  const card = await WorkerCard.create({
    worker: worker._id,
    cardId: generateCardId(),
    name: user.name,
    photo: user.avatar,
    email: user.email,
    phone: user.phone,
    skills: worker.skills.map((s) => (typeof s === 'string' ? s : s.name)),
    rating: worker.ratingAvg,
    totalJobs: worker.completedWorkCount,
    trustScore: worker.trustScore,
  });

  res.status(201).json({ success: true, card });
});

export const getMyCard = catchAsync(async (req, res) => {
  const worker = await Worker.findOne({ user: req.user._id });
  if (!worker) throw new AppError('Worker profile not found', 404);

  const card = await WorkerCard.findOne({ worker: worker._id });
  if (!card) throw new AppError('Worker card not found', 404);

  res.json({ success: true, card });
});

export const getCardById = catchAsync(async (req, res) => {
  const card = await WorkerCard.findOne({ cardId: req.params.cardId })
    .populate('worker', 'experienceYears availabilityType');

  if (!card || !card.isActive || (card.expiryDate && card.expiryDate.getTime() < Date.now())) {
    throw new AppError('Card not found or expired', 404);
  }
  // Public QR verification must never disclose personal contact details,
  // signature, emergency contact or blood group.
  res.json({
    success: true,
    card: {
      cardId: card.cardId,
      name: card.name,
      photo: card.photo,
      skills: card.skills,
      verified: card.verified,
      isActive: card.isActive,
      issueDate: card.issueDate,
      expiryDate: card.expiryDate,
      verificationDate: card.verificationDate,
      experienceYears: card.worker?.experienceYears,
      availabilityType: card.worker?.availabilityType,
    },
  });
});

export const updateCard = catchAsync(async (req, res) => {
  const worker = await Worker.findOne({ user: req.user._id });
  if (!worker) throw new AppError('Worker profile not found', 404);

  const allowed = ['emergencyContact', 'bloodGroup', 'photo', 'signature'];
  const updates = {};
  allowed.forEach((k) => { if (req.body[k] !== undefined) updates[k] = req.body[k]; });

  const card = await WorkerCard.findOneAndUpdate({ worker: worker._id }, updates, { returnDocument: 'after' });
  if (!card) throw new AppError('Worker card not found', 404);

  res.json({ success: true, card });
});

export const verifyCard = catchAsync(async (req, res) => {
  const card = await WorkerCard.findByIdAndUpdate(
    req.params.id,
    { verified: true, verifiedBy: req.user._id, verificationDate: new Date() },
    { returnDocument: 'after' }
  );
  if (!card) throw new AppError('Card not found', 404);
  res.json({ success: true, card });
});

export const deactivateCard = catchAsync(async (req, res) => {
  const worker = await Worker.findOne({ user: req.user._id });
  const card = await WorkerCard.findOneAndUpdate(
    { worker: worker?._id },
    { isActive: false },
    { returnDocument: 'after' }
  );
  if (!card) throw new AppError('Card not found', 404);
  res.json({ success: true, card });
});
