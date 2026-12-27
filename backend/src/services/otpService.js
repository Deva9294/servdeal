import User from '../models/User.js';
import BookingOTP from '../models/BookingOTP.js';
import { createHmac, randomInt } from 'crypto';

export const hashAccountOTP = (userId, otp) => {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error('JWT_SECRET is required to protect account OTPs.');
  return createHmac('sha256', secret).update(`${userId}:${String(otp || '')}`).digest('hex');
};

export const generateOTP = () =>
  randomInt(100000, 999999).toString();

export const saveOTP = async (userId, otp) => {
  const now = new Date();
  const expires = new Date(now.getTime() + Number(process.env.OTP_EXPIRE_MINUTES || 10) * 60 * 1000);
  // A resend must not clear an active brute-force lockout.
  const updated = await User.findOneAndUpdate(
    {
      _id: userId,
      $or: [
        { otpLockedUntil: { $exists: false } },
        { otpLockedUntil: null },
        { otpLockedUntil: { $lte: now } },
      ],
    },
    {
      $set: { otp: hashAccountOTP(userId, otp), otpExpires: expires, otpAttempts: 0 },
      $unset: { otpLockedUntil: 1 },
    },
    { returnDocument: 'after' }
  );
  if (!updated) {
    const error = new Error('Too many incorrect OTP attempts. Please wait 15 minutes before requesting another code.');
    error.statusCode = 429;
    error.isOperational = true;
    throw error;
  }
  return otp;
};

export const verifyOTP = async (user, otp) => {
  if (!user?._id || typeof otp !== 'string' || !/^\d{6}$/.test(otp)) return false;

  // Consume the OTP atomically. A concurrent replay can no longer verify the
  // same code twice because the first successful update removes it in MongoDB.
  const hashedOtp = hashAccountOTP(user._id, otp);
  // Accept a still-live legacy plaintext OTP once during rollout, then always
  // store new OTPs as keyed hashes so a database read cannot reveal live codes.
  const now = new Date();
  const eligibleAccount = {
    _id: user._id,
    otpExpires: { $gt: now },
    $and: [{ $or: [{ otpAttempts: { $lt: 5 } }, { otpAttempts: { $exists: false } }] }],
    $or: [
      { otpLockedUntil: { $exists: false } },
      { otpLockedUntil: null },
      { otpLockedUntil: { $lte: now } },
    ],
  };
  const verifiedUser = await User.findOneAndUpdate(
    { ...eligibleAccount, otp: { $in: [hashedOtp, otp] } },
    {
      $unset: { otp: 1, otpExpires: 1, otpLockedUntil: 1 },
      $set: { isVerified: true, otpAttempts: 0 },
    },
    { returnDocument: 'after' }
  );
  if (!verifiedUser) {
    // Increment failed attempts atomically. The fifth failure consumes the OTP
    // and locks new OTP requests and verification for 15 minutes.
    const lockUntil = new Date(now.getTime() + 15 * 60 * 1000);
    await User.updateOne(
      { ...eligibleAccount, otp: { $exists: true } },
      [
        { $set: { otpAttempts: { $add: [{ $ifNull: ['$otpAttempts', 0] }, 1] } } },
        {
          $set: {
            otpLockedUntil: {
              $cond: [{ $gte: ['$otpAttempts', 5] }, lockUntil, { $ifNull: ['$otpLockedUntil', null] }],
            },
            otp: { $cond: [{ $gte: ['$otpAttempts', 5] }, '$$REMOVE', '$otp'] },
            otpExpires: { $cond: [{ $gte: ['$otpAttempts', 5] }, '$$REMOVE', '$otpExpires'] },
          },
        },
      ],
      { updatePipeline: true }
    );
    return false;
  }

  user.otp = undefined;
  user.otpExpires = undefined;
  user.otpLockedUntil = undefined;
  user.otpAttempts = 0;
  user.isVerified = true;
  return true;
};

export const generateBookingStartOTP = async (bookingId) => {
  const otp = generateOTP();
  const expires = new Date(Date.now() + 30 * 60 * 1000);
  await BookingOTP.findOneAndUpdate(
    { booking: bookingId },
    { booking: bookingId, startOTP: hashAccountOTP(bookingId, otp), startOTPExpires: expires, startOTPVerified: false },
    { upsert: true, returnDocument: 'after' }
  );
  return otp;
};

export const verifyBookingStartOTP = async (bookingId, otp) => {
  const code = String(otp || '');
  if (!/^\d{6}$/.test(code)) return false;
  const verified = await BookingOTP.findOneAndUpdate(
    { booking: bookingId, startOTP: { $in: [hashAccountOTP(bookingId, code), code] }, startOTPExpires: { $gt: new Date() }, startOTPVerified: false },
    { $set: { startOTPVerified: true, startOTPVerifiedAt: new Date() }, $unset: { startOTP: 1, startOTPExpires: 1 } },
    { returnDocument: 'after' }
  );
  return Boolean(verified);
};

export const generateBookingCompleteOTP = async (bookingId) => {
  const otp = generateOTP();
  const expires = new Date(Date.now() + 60 * 60 * 1000);
  await BookingOTP.findOneAndUpdate(
    { booking: bookingId },
    { completeOTP: hashAccountOTP(bookingId, otp), completeOTPExpires: expires, completeOTPVerified: false },
    { upsert: true, returnDocument: 'after' }
  );
  return otp;
};

export const verifyBookingCompleteOTP = async (bookingId, otp) => {
  const code = String(otp || '');
  if (!/^\d{6}$/.test(code)) return false;
  const verified = await BookingOTP.findOneAndUpdate(
    { booking: bookingId, completeOTP: { $in: [hashAccountOTP(bookingId, code), code] }, completeOTPExpires: { $gt: new Date() }, completeOTPVerified: false },
    { $set: { completeOTPVerified: true, completeOTPVerifiedAt: new Date() }, $unset: { completeOTP: 1, completeOTPExpires: 1 } },
    { returnDocument: 'after' }
  );
  return Boolean(verified);
};
