import User from '../models/User.js';
import { sendNotificationEmail } from './emailOtpService.js';
import { sendSmsNotification } from './smsService.js';

/**
 * Deliver persisted booking/payment notifications to customer/provider contact
 * channels. In-app notification remains the source of truth; external delivery
 * failures never roll back a booking or payment transaction.
 */
export async function deliverNotificationChannels(notification) {
  const user = await User.findById(notification.user)
    .select('name email phone role emailNotificationsEnabled smsNotificationsEnabled')
    .lean();

  if (!user || !['customer', 'provider'].includes(user.role)) {
    return { skipped: true, reason: 'recipient_not_customer_or_provider' };
  }

  const title = String(notification.title || 'ServDeal notification').slice(0, 120);
  const body = String(notification.message || '').slice(0, 500);
  const tasks = [];

  if (user.email && user.emailNotificationsEnabled !== false) {
    tasks.push(
      sendNotificationEmail(user.email, title, body)
        .then(() => ({ channel: 'email', success: true }))
        .catch((error) => {
          console.error('[Notification delivery] email failed', {
            notificationId: String(notification._id),
            code: String(error?.code || 'EMAIL_ERROR').slice(0, 40),
          });
          return { channel: 'email', success: false };
        })
    );
  }

  if (user.phone && user.smsNotificationsEnabled !== false) {
    tasks.push(
      sendSmsNotification(user.phone, title, body)
        .then(() => ({ channel: 'sms', success: true }))
        .catch((error) => {
          console.error('[Notification delivery] SMS failed', {
            notificationId: String(notification._id),
            code: String(error?.code || 'SMS_ERROR').slice(0, 40),
          });
          return { channel: 'sms', success: false };
        })
    );
  }

  return Promise.all(tasks);
}
