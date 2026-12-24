import Employer from '../models/Employer.js';
import { AppError } from '../utils/AppError.js';
import { catchAsync } from '../utils/catchAsync.js';

const employerTypes = ['individual', 'business', 'contractor', 'industry'];

export const registerEmployer = catchAsync(async (req, res) => {
  const existing = await Employer.findOne({ user: req.user._id });
  if (existing) throw new AppError('Employer profile already exists', 409);

  const companyName = String(req.body?.companyName || '').trim().slice(0, 120);
  const employerType = req.body?.employerType || 'individual';
  if (!companyName) throw new AppError('Company or hirer name is required.', 400);
  if (!employerTypes.includes(employerType)) throw new AppError('Choose a valid employer type.', 400);

  const employer = await Employer.create({
    user: req.user._id,
    companyName,
    employerType,
  });

  res.status(201).json({ success: true, employer });
});

export const getMyEmployerProfile = catchAsync(async (req, res) => {
  const employer = await Employer.findOne({ user: req.user._id });
  if (!employer) throw new AppError('Employer profile not found', 404);
  res.json({ success: true, employer });
});

export const updateMyEmployerProfile = catchAsync(async (req, res) => {
  const updates = {};
  if (req.body?.companyName !== undefined) {
    const companyName = String(req.body.companyName).trim().slice(0, 120);
    if (!companyName) throw new AppError('Company or hirer name cannot be empty.', 400);
    updates.companyName = companyName;
  }
  if (req.body?.employerType !== undefined) {
    if (!employerTypes.includes(req.body.employerType)) throw new AppError('Choose a valid employer type.', 400);
    updates.employerType = req.body.employerType;
  }
  if (!Object.keys(updates).length) throw new AppError('No supported employer profile fields were provided.', 400);

  const employer = await Employer.findOneAndUpdate({ user: req.user._id }, { $set: updates }, {
    returnDocument: 'after',
    runValidators: true,
  });
  if (!employer) throw new AppError('Employer profile not found', 404);
  res.json({ success: true, employer });
});
