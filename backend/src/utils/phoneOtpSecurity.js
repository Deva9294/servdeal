import { createHmac, timingSafeEqual } from 'crypto';

export const hashPendingPhoneOTP = (phone, otp) => {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error('JWT_SECRET is required to protect pending phone OTPs.');
  return createHmac('sha256', secret)
    .update(`${phone}:${String(otp || '')}`)
    .digest('hex');
};

export const matchesPendingPhoneOTP = (phone, otp, storedHash) => {
  const candidate = Buffer.from(hashPendingPhoneOTP(phone, otp), 'hex');
  const stored = Buffer.from(String(storedHash || ''), 'hex');
  return candidate.length === stored.length && timingSafeEqual(candidate, stored);
};
