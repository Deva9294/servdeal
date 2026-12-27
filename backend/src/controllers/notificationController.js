import Notification from '../models/Notification.js';
import User from '../models/User.js';
import { catchAsync } from '../utils/catchAsync.js';

export const getNotifications = catchAsync(async (req, res) => {
  const notifications = await Notification.find({ user: req.user._id })
    .sort('-createdAt')
    .limit(50);
  res.json({ success: true, data: notifications });
});

export const markRead = catchAsync(async (req, res) => {
  await Notification.updateMany(
    { user: req.user._id, _id: { $in: req.body.ids || [] } },
    { isRead: true }
  );
  res.json({ success: true });
});

export const registerDeviceToken = catchAsync(async (req, res) => {
  if (!['customer', 'provider', 'worker'].includes(req.user.role)) {
    return res.status(403).json({ success: false, message: 'Push notifications are available only for customer, provider, and worker accounts.' });
  }
  const token = typeof req.body.token === 'string' ? req.body.token.trim() : '';
  if (token.length < 20 || token.length > 4096) {
    return res.status(400).json({ success: false, message: 'A valid Firebase device token is required.' });
  }
  await User.updateOne(
    { _id: req.user._id, deletedAt: null },
    { $addToSet: { fcmTokens: token } }
  );
  res.json({ success: true, message: 'Device registered for push notifications.' });
});

export const removeDeviceToken = catchAsync(async (req, res) => {
  const token = typeof req.query.token === 'string' ? req.query.token.trim() : '';
  if (token.length < 20 || token.length > 4096) {
    return res.status(400).json({ success: false, message: 'A valid Firebase device token is required.' });
  }
  await User.updateOne({ _id: req.user._id }, { $pull: { fcmTokens: token } });
  res.json({ success: true, message: 'Device removed from push notifications.' });
});
