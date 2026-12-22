import { AppError } from './AppError.js';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ALLOWED_REGISTRATION_ROLES = new Set(['customer', 'provider', 'worker', 'employer', 'employee']);

export const normalizeEmail = (value) =>
  typeof value === 'string' ? value.trim().toLowerCase() : '';

export const isValidEmail = (value) => {
  const email = normalizeEmail(value);
  return EMAIL_PATTERN.test(email) && email.length <= 254;
};

export const validateRegistrationInput = (body = {}) => {
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const email = normalizeEmail(body.email);
  const password = typeof body.password === 'string' ? body.password : '';

  if (!name || name.length > 80) throw new AppError('Name is required and must be 80 characters or fewer.', 400);
  if (!EMAIL_PATTERN.test(email) || email.length > 254) throw new AppError('Enter a valid email address.', 400);
  if (password.length < 8 || Buffer.byteLength(password, 'utf8') > 72) {
    throw new AppError('Password must be between 8 and 72 characters.', 400);
  }

  return {
    name,
    email,
    password,
    role: ALLOWED_REGISTRATION_ROLES.has(body.role) ? body.role : 'customer',
  };
};

export const validateLoginInput = (body = {}) => {
  const email = normalizeEmail(body.email);
  const password = typeof body.password === 'string' ? body.password : '';
  if (!EMAIL_PATTERN.test(email) || email.length > 254 || !password || Buffer.byteLength(password, 'utf8') > 72) {
    throw new AppError('Invalid email or password.', 400);
  }
  return { email, password };
};

export const validateNewPassword = (value) => {
  if (typeof value !== 'string' || value.length < 8 || Buffer.byteLength(value, 'utf8') > 72) {
    throw new AppError('Password must be between 8 and 72 characters.', 400);
  }
  return value;
};
