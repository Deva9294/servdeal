import User from '../models/User.js';
import { AppError } from '../utils/AppError.js';
import { verifyToken } from '../utils/generateToken.js';
import { catchAsync } from '../utils/catchAsync.js';

export const protect = catchAsync(async (req, res, next) => {
  let token;
  if (req.headers.authorization?.startsWith('Bearer')) {
    token = req.headers.authorization.split(' ')[1];
  } else if (req.cookies?.token) {
    token = req.cookies.token;
  }

  if (!token) return next(new AppError('Please log in', 401));

  let decoded;
  try {
    decoded = verifyToken(token);
  } catch (err) {
    return next(new AppError('Invalid or expired token', 401));
  }
  
  const user = await User.findById(decoded.id);
  if (!user || user.deletedAt) return next(new AppError('User no longer exists', 401));
  if (user.isBlocked) return next(new AppError('Account blocked', 403));

  req.user = user;
  next();
});

export const restrictTo =
  (...roles) =>
  (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return next(new AppError('Not authorized', 403));
    }
    next();
  };


/**
 * Optional authentication for public resources that can expose extra details to signed-in users.
 * Invalid or expired optional tokens are treated as anonymous requests.
 */
export const optionalAuth = async (req, res, next) => {
  let token;
  if (req.headers.authorization?.startsWith('Bearer')) {
    token = req.headers.authorization.split(' ')[1];
  } else if (req.cookies?.token) {
    token = req.cookies.token;
  }
  if (!token) return next();

  try {
    const decoded = verifyToken(token);
    const user = await User.findById(decoded.id);
    if (user && !user.isBlocked && !user.deletedAt) req.user = user;
  } catch {
    // Public route remains accessible when an optional token is missing or expired.
  }
  return next();
};
