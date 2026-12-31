import { randomBytes } from 'crypto';
import User from '../models/User.js';
import Wallet from '../models/Wallet.js';
import Provider from '../models/Provider.js';
import ProviderProfile from '../models/ProviderProfile.js';
import { AppError } from '../utils/AppError.js';
import { catchAsync } from '../utils/catchAsync.js';
import { signAccessToken, signRefreshToken } from '../utils/generateToken.js';
import { generateOTP, saveOTP, verifyOTP } from '../services/otpService.js';
import { sendEmailOtp as sendEmailOtpService, sendPasswordResetEmail } from '../services/emailService.js';
import { normalizeIndianPhone } from '../utils/phone.js';
import { normalizeEmail, isValidEmail, validateLoginInput, validateRegistrationInput, validateNewPassword } from '../utils/authValidation.js';

const isRequestedRoleMatch = (userRole, requestedRole) => requestedRole === 'admin'
  ? ['admin', 'superadmin'].includes(userRole)
  : userRole === requestedRole;

const sendTokens = (user, res) => {
  const payload = { id: user._id, role: user.role };
  const token = signAccessToken(payload);
  const refreshToken = signRefreshToken(payload);
  const isProd = process.env.NODE_ENV === 'production';
  res.cookie('token', token, {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
  return res.json({
    success: true,
    token,
    refreshToken,
    user: {
      id: user._id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role,
      avatar: user.avatar,
      city: user.city,
    },
  });
};

export const register = catchAsync(async (req, res) => {
  const { name, email, password, role } = validateRegistrationInput(req.body);
  const normalizedPhone = normalizeIndianPhone(req.body.phone);
  if (!normalizedPhone) throw new AppError('Invalid phone number', 400);

  if (await User.findOne({ $or: [{ email }, { phone: normalizedPhone }] })) {
    throw new AppError('Email or phone already registered', 400);
  }
  const allowedRoles = ['customer', 'provider', 'worker', 'employer', 'employee'];
  const selectedRole = allowedRoles.includes(role) ? role : 'customer';

  const referralCode = `SD${Date.now().toString(36).toUpperCase().slice(-6)}`;
  const user = await User.create({
    name,
    email,
    phone: normalizedPhone,
    password,
    role: selectedRole,
    referralCode,
  });
  await Wallet.create({ user: user._id });

  // Auto-create provider records for provider registrations
  if (selectedRole === 'provider') {
    await Provider.create({
      user: user._id,
      verificationStatus: 'pending_verification',
      city: '',
    });
    await ProviderProfile.create({
      user: user._id,
      overallStatus: 'incomplete',
    });
  }

  return sendTokens(user, res);
});

export const login = catchAsync(async (req, res) => {
  const { email, password } = validateLoginInput(req.body);
  const requestedRole = String(req.body.role || '').trim();
  const allowedRoles = ['customer', 'provider', 'worker', 'employer', 'employee', 'admin'];
  if (requestedRole && !allowedRoles.includes(requestedRole)) throw new AppError('Invalid login role selected.', 400);
  const user = await User.findOne({ email }).select('+password');
  if (user?.deletedAt) throw new AppError('This account has been deleted.', 403);
  if (user?.isBlocked) throw new AppError('This account is blocked. Contact support.', 403);
  if (!user || !user.password || !(await user.comparePassword(password))) {
    throw new AppError('Invalid email or password', 401);
  }
  if (requestedRole && !isRequestedRoleMatch(user.role, requestedRole)) throw new AppError(`This account is registered as ${user.role}. Please select the ${user.role} login.`, 403);
  return sendTokens(user, res);
});

export const sendOtp = catchAsync(async (req, res) => {
  // Legacy /otp/send endpoint now uses email exclusively; SMS/MSG91 is disabled.
  const email = normalizeEmail(req.body.email);
  if (!isValidEmail(email) || email.endsWith('@servdeal.temp')) {
    throw new AppError('Enter the registered email address to receive your OTP.', 400);
  }

  const user = await User.findOne({ email });
  if (!user) {
    return res.json({ success: true, message: 'If an account exists with this email, an OTP has been sent.', email });
  }
  if (user.deletedAt) throw new AppError('This account has been deleted.', 403);
  if (user.isBlocked) throw new AppError('This account is blocked. Contact support.', 403);

  const otp = generateOTP();
  await saveOTP(user._id, otp);
  try {
    await sendEmailOtpService(email, user.name, otp);
  } catch (err) {
    console.error('[OTP Email]', err.message);
    if (process.env.NODE_ENV === 'production') {
      await User.findByIdAndUpdate(user._id, { $unset: { otp: 1, otpExpires: 1 } });
      throw new AppError('Could not send email OTP. Please try again later.', 503);
    }
    return res.json({ success: true, message: 'OTP generated for local testing (email delivery is not configured).', email, otp });
  }

  res.json({ success: true, message: 'OTP sent to your email', email });
});

export const verifyOtpLogin = catchAsync(async (req, res) => {
  // Legacy /otp/verify endpoint now verifies email OTP only.
  const email = normalizeEmail(req.body.email);
  const otp = String(req.body.otp || '');
  if (!isValidEmail(email) || email.endsWith('@servdeal.temp')) {
    throw new AppError('Enter the registered email address used to request the OTP.', 400);
  }
  const user = await User.findOne({ email }).select('+otp +otpExpires');
  if (!user) throw new AppError('Invalid or expired OTP', 400);
  const requestedRole = String(req.body.role || '').trim();
  const allowedRoles = ['customer', 'provider', 'worker', 'employer', 'employee', 'admin'];
  if (requestedRole && !allowedRoles.includes(requestedRole)) throw new AppError('Invalid login role selected.', 400);
  if (requestedRole && !isRequestedRoleMatch(user.role, requestedRole)) throw new AppError(`This account is registered as ${user.role}. Please select the ${user.role} login.`, 403);
  if (user.deletedAt) throw new AppError('This account has been deleted.', 403);
  if (user.isBlocked) throw new AppError('This account is blocked. Contact support.', 403);
  const valid = await verifyOTP(user, otp);
  if (!valid) throw new AppError('Invalid or expired OTP', 400);
  return sendTokens(user, res);
});

// =========================================
// Email OTP Authentication
// =========================================

export const sendEmailOtp = catchAsync(async (req, res) => {
  const email = normalizeEmail(req.body.email);
  if (!isValidEmail(email)) {
    throw new AppError('Valid email is required', 400);
  }

  const user = await User.findOne({ email });
  if (user?.email?.endsWith('@servdeal.temp')) throw new AppError('Add a valid email address to your account before using email OTP login.', 400);
  if (!user) {
    return res.json({
      success: true,
      message: 'If an account exists with this email, an OTP has been sent.',
      email,
    });
  }

  const otp = generateOTP();
  await saveOTP(user._id, otp);

  try {
    await sendEmailOtpService(email, user.name, otp);
  } catch (err) {
    console.error('[Email OTP]', err.message);
    if (process.env.NODE_ENV === 'production') {
      await User.findByIdAndUpdate(user._id, { $unset: { otp: 1, otpExpires: 1 } });
      throw new AppError('Could not send email OTP. Please try again later.', 503);
    }
    return res.json({
      success: true,
      message: 'OTP generated for local testing (email delivery is not configured).',
      email,
      otp,
    });
  }

  res.json({ success: true, message: 'OTP sent to your email', email });
});

export const verifyEmailOtp = catchAsync(async (req, res) => {
  const email = normalizeEmail(req.body.email);
  const otp = String(req.body.otp || '');
  const user = await User.findOne({ email }).select('+otp +otpExpires');
  if (!user) throw new AppError('User not found', 404);
  const requestedRole = String(req.body.role || '').trim();
  const allowedRoles = ['customer', 'provider', 'worker', 'employer', 'employee', 'admin'];
  if (requestedRole && !allowedRoles.includes(requestedRole)) throw new AppError('Invalid login role selected.', 400);
  if (requestedRole && !isRequestedRoleMatch(user.role, requestedRole)) throw new AppError(`This account is registered as ${user.role}. Please select the ${user.role === 'superadmin' ? 'admin' : user.role} login.`, 403);
  if (user.deletedAt) throw new AppError('This account has been deleted.', 403);
  if (user.isBlocked) throw new AppError('This account is blocked. Contact support.', 403);

  const valid = await verifyOTP(user, otp);
  if (!valid) throw new AppError('Invalid or expired OTP', 400);
  return sendTokens(user, res);
});

export const resendEmailOtp = catchAsync(async (req, res) => {
  const email = normalizeEmail(req.body.email);
  const user = await User.findOne({ email });
  if (!user) throw new AppError('User not found', 404);
  if (user.email.endsWith('@servdeal.temp')) throw new AppError('Add a valid email address to your account before using email OTP login.', 400);
  if (user.deletedAt) throw new AppError('This account has been deleted.', 403);
  if (user.isBlocked) throw new AppError('This account is blocked. Contact support.', 403);

  const otp = generateOTP();
  await saveOTP(user._id, otp);

  try {
    await sendEmailOtpService(email, user.name, otp);
  } catch (err) {
    console.error('[Resend Email OTP]', err.message);
    if (process.env.NODE_ENV === 'production') {
      await User.findByIdAndUpdate(user._id, { $unset: { otp: 1, otpExpires: 1 } });
      throw new AppError('Could not resend email OTP. Please try again later.', 503);
    }
    return res.json({
      success: true,
      message: 'OTP regenerated for local testing (email delivery is not configured).',
      otp,
    });
  }

  res.json({ success: true, message: 'New OTP sent to your email' });
});

// =========================================
// Forgot Password (via Email)
// =========================================

export const forgotPassword = catchAsync(async (req, res) => {
  const email = normalizeEmail(req.body.email);
  const user = email ? await User.findOne({ email }) : null;

  if (user) {
    const otp = generateOTP();
    await saveOTP(user._id, otp);
    try {
      await sendPasswordResetEmail(user.email, user.name, otp);
    } catch (err) {
      console.error('[Forgot Password Email]', err.message);
      await User.findByIdAndUpdate(user._id, { $unset: { otp: 1, otpExpires: 1 } });
    }
  }

  res.json({
    success: true,
    message: 'If an account exists with that email, a password reset OTP has been sent.',
  });
});

export const resetPassword = catchAsync(async (req, res) => {
  const email = normalizeEmail(req.body.email);
  const password = validateNewPassword(req.body.password);
  const { otp } = req.body;
  const user = await User.findOne({ email }).select('+password +otp +otpExpires');
  if (!user) throw new AppError('User not found', 404);
  const valid = await verifyOTP(user, String(otp || ''));
  if (!valid) throw new AppError('Invalid OTP', 400);
  user.password = password;
  await user.save();
  res.json({ success: true, message: 'Password updated' });
});


export const googleLogin = catchAsync(async (req, res) => {
  const { credential, role, phone } = req.body;
  if (!credential || typeof credential !== 'string' || credential.length > 10000) {
    throw new AppError('Google credential is required', 400);
  }
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) throw new AppError('Google sign-in is not configured yet. Please use email and password.', 503);

  // Google tokeninfo validates the signed ID token. The audience, issuer,
  // expiry and verified email are checked again before any account is changed.
  let claims;
  try {
    const response = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`);
    if (!response.ok) throw new Error('Google rejected the credential');
    claims = await response.json();
  } catch {
    throw new AppError('Google sign-in could not be verified. Please try again.', 401);
  }
  const issuerOk = ['accounts.google.com', 'https://accounts.google.com'].includes(claims.iss);
  if (!issuerOk || claims.aud !== clientId || Number(claims.exp) * 1000 <= Date.now()
      || !(claims.email_verified === true || claims.email_verified === 'true') || !claims.sub || !claims.email) {
    throw new AppError('Google account verification failed.', 401);
  }

  const email = String(claims.email).trim().toLowerCase();
  let user = await User.findOne({ $or: [{ googleId: String(claims.sub) }, { email }] });
  if (user) {
    if (role && !isRequestedRoleMatch(user.role, role)) throw new AppError(`This account is registered as ${user.role}. Please select the ${user.role} login.`, 403);
    if (user.deletedAt) throw new AppError('This account has been deleted.', 403);
    if (user.isBlocked) throw new AppError('This account is blocked. Contact support.', 403);
    if (user.googleId && user.googleId !== String(claims.sub)) {
      throw new AppError('This email is already linked to another Google account.', 409);
    }
    // A verified Google email proves control of the same email on an existing
    // account. Preserve its existing role, wallet, provider profile and records.
    if (!user.googleId) {
      user.googleId = String(claims.sub);
      user.isVerified = true;
      if (!user.avatar && claims.picture) user.avatar = claims.picture;
      await user.save();
    }
    return sendTokens(user, res);
  }

  if (role === 'admin') throw new AppError('Admin accounts cannot be created through public Google sign-in.', 403);
  const normalizedPhone = normalizeIndianPhone(phone);
  if (!normalizedPhone) throw new AppError('Enter your 10-digit mobile number to create a new account.', 400);
  if (await User.findOne({ phone: normalizedPhone })) {
    throw new AppError('This mobile number is already registered. Sign in to your existing account first.', 409);
  }
  const allowedRoles = ['customer', 'provider', 'worker', 'employer', 'employee'];
  const selectedRole = allowedRoles.includes(role) ? role : 'customer';
  const userName = String(claims.name || claims.given_name || email.split('@')[0]).trim().slice(0, 80);
  user = await User.create({
    name: userName,
    email,
    phone: normalizedPhone,
    googleId: String(claims.sub),
    avatar: claims.picture || '',
    isVerified: true,
    role: selectedRole,
    referralCode: `SD${Date.now().toString(36).toUpperCase().slice(-6)}`,
  });
  await Wallet.create({ user: user._id });
  if (selectedRole === 'provider') {
    await Provider.create({ user: user._id, verificationStatus: 'pending_verification', city: '' });
    await ProviderProfile.create({ user: user._id, overallStatus: 'incomplete' });
  }
  return sendTokens(user, res);
});

export const getMe = catchAsync(async (req, res) => {
  const user = await User.findById(req.user._id)
    .select('-password -otp -otpExpires -refreshToken');
  if (!user) throw new AppError('User not found', 404);
  res.json({ success: true, user });
});

export const logout = catchAsync(async (req, res) => {
  const isProd = process.env.NODE_ENV === 'production';
  res.clearCookie('token', { secure: isProd, sameSite: isProd ? 'none' : 'lax' });
  res.json({ success: true, message: 'Logged out' });
});
