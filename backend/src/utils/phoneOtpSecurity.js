import { createHmac } from 'crypto';

export const hashPendingPhoneOTP = (phone, otp) => {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error('JWT_SECRET is required to protect pending phone OTPs.');
  return createHmac('sha256', secret)
    .update(`${phone}:${String(otp || '')}`)
    .digest('hex');
};

