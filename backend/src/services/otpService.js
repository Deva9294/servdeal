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
  const expires = new Date(Date.now() + (process.env.OTP_EXPIRE_MINUTES || 10) * 60 * 1000);
  await User.findByIdAndUpdate(userId, { otp: hashAccountOTP(userId, otp), otpExpires: expires });
  return otp;
};

export const verifyOTP = async (user, otp) => {
  if (!user?._id || typeof otp !== 'string' || !/^\d{6}$/.test(otp)) return false;

  // Consume the OTP atomically. A concurrent replay can no longer verify the
  // same code twice because the first successful update removes it in MongoDB.
  const hashedOtp = hashAccountOTP(user._id, otp);
  // Accept a still-live legacy plaintext OTP once during rollout, then always
  // store new OTPs as keyed hashes so a database read cannot reveal live codes.
  const verifiedUser = await User.findOneAndUpdate(
    { _id: user._id, otp: { $in: [hashedOtp, otp] }, otpExpires: { $gt: new Date() } },
    { $unset: { otp: 1, otpExpires: 1 }, $set: { isVerified: true } },
    { returnDocument: 'after' }
  );
  if (!verifiedUser) return false;

  user.otp = undefined;
  user.otpExpires = undefined;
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
