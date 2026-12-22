import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import { normalizeIndianPhone } from '../utils/phone.js';

const otpKeyGenerator = (req) => {
  const phone = normalizeIndianPhone(req.body?.phone);
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  return `${ipKeyGenerator(req.ip)}:${phone || email || 'unknown'}`;
};

export const otpSendLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  message: { success: false, message: 'Too many OTP requests. Try again in 15 minutes.' },
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: otpKeyGenerator,
});

export const otpVerifyLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: { success: false, message: 'Too many verification attempts.' },
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => req.body?.phone || req.ip,
});
