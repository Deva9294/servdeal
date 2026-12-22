import User from '../models/User.js';
import BookingOTP from '../models/BookingOTP.js';
import { randomInt } from 'crypto';

export const generateOTP = () =>
  randomInt(100000, 999999).toString();

export const saveOTP = async (userId, otp) => {
  const expires = new Date(Date.now() + (process.env.OTP_EXPIRE_MINUTES || 10) * 60 * 1000);
  await User.findByIdAndUpdate(userId, { otp, otpExpires: expires });
  return otp;
};

export const verifyOTP = async (user, otp) => {
  if (!user?._id || typeof otp !== 'string' || !/^\\d{6}$/.test(otp)) return false;

  // Consume the OTP atomically. A concurrent replay can no longer verify the
  // same code twice because the first successful update removes it in MongoDB.
  const verifiedUser = await User.findOneAndUpdate(
    { _id: user._id, otp, otpExpires: { $gt: new Date() } },
    { $unset: { otp: 1, otpExpires: 1 }, $set: { isVerified: true } },
    { new: true }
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
    { booking: bookingId, startOTP: otp, startOTPExpires: expires, startOTPVerified: false },
    { upsert: true, new: true }
  );
  return otp;
};

export const verifyBookingStartOTP = async (bookingId, otp) => {
  const record = await BookingOTP.findOne({ booking: bookingId });
  if (!record || !record.startOTP || record.startOTPExpires < new Date()) return false;
  if (record.startOTP !== otp) return false;
  record.startOTPVerified = true;
  record.startOTPVerifiedAt = new Date();
  await record.save();
  return true;
};

export const generateBookingCompleteOTP = async (bookingId) => {
  const otp = generateOTP();
  const expires = new Date(Date.now() + 60 * 60 * 1000);
  await BookingOTP.findOneAndUpdate(
    { booking: bookingId },
    { completeOTP: otp, completeOTPExpires: expires, completeOTPVerified: false },
    { upsert: true, new: true }
  );
  return otp;
};

export const verifyBookingCompleteOTP = async (bookingId, otp) => {
  const record = await BookingOTP.findOne({ booking: bookingId });
  if (!record || !record.completeOTP || record.completeOTPExpires < new Date()) return false;
  if (record.completeOTP !== otp) return false;
  record.completeOTPVerified = true;
  record.completeOTPVerifiedAt = new Date();
  await record.save();
  return true;
};
