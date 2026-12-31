import User from '../models/User.js';
import { catchAsync } from '../utils/catchAsync.js';
import { AppError } from '../utils/AppError.js';
import { uploadToCloudinary } from '../utils/cloudinaryUpload.js';
import { hasAllowedImageSignature } from '../utils/imageSignature.js';

export const updateMe = catchAsync(async (req, res) => {
  // Email and phone are login identifiers. They must only change through a
  // dedicated ownership-verification flow, never through generic profile edits.
  const emailChanged = req.body.email !== undefined
    && String(req.body.email).trim().toLowerCase() !== String(req.user.email || '').trim().toLowerCase();
  const phoneChanged = req.body.phone !== undefined
    && String(req.body.phone).replace(/\D/g, '') !== String(req.user.phone || '').replace(/\D/g, '');
  if (emailChanged || phoneChanged) {
    throw new AppError('Email and mobile number changes require a separate verification process.', 403);
  }
  const allowed = ['name', 'city', 'state', 'preferredLanguage', 'notificationsEnabled', 'emailNotificationsEnabled', 'themePreference', 'avatar'];
  const updates = {};
  allowed.forEach((k) => {
    if (req.body[k] !== undefined) updates[k] = req.body[k];
  });

  // allow location update as an object: { location: { lat, lng } }
  if (req.body.location && typeof req.body.location === 'object') {
    const { lat, lng } = req.body.location;
    if (typeof lat === 'number' && typeof lng === 'number') {
      updates.location = { lat, lng };
    }
  }

  const user = await User.findByIdAndUpdate(req.user._id, updates, { returnDocument: 'after' }).select('-password -otp -otpExpires -refreshToken');

  // User profile location is not the provider's permanent shop GPS pin.
  // Provider live GPS has its own guarded endpoint and booking-state checks.
  res.json({ success: true, data: user });
});

export const getMyAddresses = catchAsync(async (req, res) => {
  const user = await User.findById(req.user._id).select('addresses');
  res.json({ success: true, data: user.addresses });
});

export const addAddress = catchAsync(async (req, res) => {
  const user = await User.findById(req.user._id);
  if (req.body.isDefault) user.addresses.forEach((a) => (a.isDefault = false));
  user.addresses.push(req.body);
  await user.save();
  res.json({ success: true, data: user.addresses });
});

export const deleteAddress = catchAsync(async (req, res) => {
  const user = await User.findById(req.user._id);
  const idx = user.addresses.findIndex((a) => a._id.toString() === req.params.id);
  if (idx === -1) throw new AppError('Address not found', 404);
  user.addresses.splice(idx, 1);
  await user.save();
  res.json({ success: true, data: user.addresses });
});

export const setDefaultAddress = catchAsync(async (req, res) => {
  const user = await User.findById(req.user._id);
  const address = user.addresses.id(req.params.id);
  if (!address) throw new AppError('Address not found', 404);
  user.addresses.forEach((a) => (a.isDefault = false));
  address.isDefault = true;
  await user.save();
  res.json({ success: true, data: user.addresses });
});

export const uploadAvatar = catchAsync(async (req, res) => {
  if (!req.file) throw new AppError('No file uploaded', 400);
  if (!hasAllowedImageSignature(req.file.buffer, req.file.mimetype)) {
    throw new AppError('Uploaded avatar is not a valid JPG, PNG or WEBP image.', 400);
  }
  const result = await uploadToCloudinary(req.file.buffer, `users/${req.user._id}/avatar`);
  const user = await User.findByIdAndUpdate(
    req.user._id,
    { avatar: result.secure_url },
    { returnDocument: 'after' }
  ).select('-password -otp -otpExpires -refreshToken');
  res.json({ success: true, message: 'Avatar uploaded', avatar: result.secure_url, user });
});


export const getMe = catchAsync(async (req, res) => {
  const user = await User.findById(req.user._id)
    .select('-password -otp -otpExpires -refreshToken');
  if (!user) throw new AppError('User not found', 404);
  res.json({ success: true, data: user });
});

export const changePassword = catchAsync(async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  if (typeof currentPassword !== 'string' || typeof newPassword !== 'string' || newPassword.length < 8 || Buffer.byteLength(newPassword, 'utf8') > 72) {
    throw new AppError('Enter your current password and a new password of at least 8 characters.', 400);
  }

  const user = await User.findById(req.user._id).select('+password');
  if (!user || !user.password) throw new AppError('Password login is not enabled for this account.', 400);
  const matches = await user.comparePassword(currentPassword);
  if (!matches) throw new AppError('Current password is incorrect.', 401);

  user.password = newPassword;
  await user.save();
  res.json({ success: true, message: 'Password updated successfully.' });
});


export const getPublicEmployeeCredential = catchAsync(async (req, res) => {
  const user = await User.findOne({ _id: req.params.id, role: 'employee', deletedAt: null })
    .select('name avatar role isVerified isBlocked createdAt');
  if (!user || user.isBlocked) throw new AppError('Employee credential is not active.', 404);
  res.json({
    success: true,
    credential: {
      id: `SDE-${String(user._id).slice(-8).toUpperCase()}`,
      name: user.name,
      avatar: user.avatar || '',
      role: 'ServDeal Employee',
      verified: Boolean(user.isVerified),
      status: user.isVerified ? 'verified' : 'verification_pending',
      issuedAt: user.createdAt,
    },
  });
});
