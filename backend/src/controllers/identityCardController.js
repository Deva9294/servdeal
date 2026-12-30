import User from '../models/User.js';
import Provider from '../models/Provider.js';
import Worker from '../models/Worker.js';
import { catchAsync } from '../utils/catchAsync.js';
import { AppError } from '../utils/AppError.js';

const roleMeta = {
  provider: { prefix: 'PROV', label: 'SERVICE PROVIDER', title: 'Service Provider' },
  worker: { prefix: 'WRK', label: 'SKILLED WORKER', title: 'Skilled Worker' },
  employee: { prefix: 'EMP', label: 'EMPLOYEE', title: 'ServDeal Employee' },
};

const makeCardNumber = (role, userId) => {
  const meta = roleMeta[role];
  return meta ? `SD-${meta.prefix}-${String(userId).slice(-8).toUpperCase()}` : null;
};

export const getMyIdentityCard = catchAsync(async (req, res) => {
  const user = await User.findById(req.user._id).select('name email phone role avatar city state isVerified identityCardSignature identityCardIssuedAt createdAt');
  if (!user || !roleMeta[user.role]) throw new AppError('ServDeal ID Card is available for Provider, Worker and Employee accounts only.', 403);

  let details = {};
  let verificationStatus = user.isVerified ? 'account-verified' : 'pending';
  if (user.role === 'provider') {
    const provider = await Provider.findOne({ user: user._id }).select('fullName shopName profilePicture skills categories experienceYears verificationStatus shopLocationVerificationStatus shopAddress');
    if (!provider) throw new AppError('Complete your Provider profile before generating the ID Card.', 409);
    details = { designation: roleMeta.provider.title, organisation: provider.shopName || 'Independent Service Provider', photo: provider.profilePicture || user.avatar || '', skills: provider.skills || [], categories: provider.categories || [], experienceYears: provider.experienceYears || 0, address: provider.shopAddress || {} };
    verificationStatus = provider.verificationStatus === 'verified' && provider.shopLocationVerificationStatus === 'verified'\n      ? 'verified'\n      : provider.verificationStatus === 'rejected' || provider.shopLocationVerificationStatus === 'rejected'\n        ? 'rejected'\n        : 'pending_verification';
  } else if (user.role === 'worker') {
    const worker = await Worker.findOne({ user: user._id }).populate('skills', 'name');
    if (!worker) throw new AppError('Complete your Worker profile before generating the ID Card.', 409);
    details = { designation: roleMeta.worker.title, organisation: 'ServDeal Worker Network', photo: worker.profilePicture || user.avatar || '', skills: (worker.skills || []).map((skill) => skill.name), experienceYears: worker.experienceYears || 0, address: worker.address || {} };
    verificationStatus = worker.verificationStatus || 'pending';
  } else {
    details = { designation: roleMeta.employee.title, organisation: 'ServDeal Solution Pvt Ltd', skills: [], experienceYears: 0, address: { city: user.city || '', state: user.state || '' } };
  }

  res.json({ success: true, data: {
    cardNumber: makeCardNumber(user.role, user._id),
    role: user.role,
    roleLabel: roleMeta[user.role].label,
    name: user.name,
    email: user.email,
    phone: user.phone,
    photo: details.photo || user.avatar || '',
    signature: user.identityCardSignature || '',
    issuedAt: user.identityCardIssuedAt || null,
    verificationStatus,
    ...details,
  } });
});

export const updateMyIdentityCard = catchAsync(async (req, res) => {
  const signature = String(req.body.signature || '').trim();
  if (signature.length < 2 || signature.length > 80) throw new AppError('Enter your full name as signature (2–80 characters).', 400);
  const user = await User.findById(req.user._id);
  if (!user || !roleMeta[user.role]) throw new AppError('ID Card is not available for this account.', 403);
  if (signature.toLocaleLowerCase() !== String(user.name || '').trim().toLocaleLowerCase()) {
    throw new AppError('For identity safety, signature must match your registered account name.', 400);
  }
  user.identityCardSignature = signature;
  if (!user.identityCardIssuedAt) user.identityCardIssuedAt = new Date();
  await user.save();
  res.json({ success: true, message: 'ID Card signature saved.', data: { signature: user.identityCardSignature, issuedAt: user.identityCardIssuedAt } });
});
