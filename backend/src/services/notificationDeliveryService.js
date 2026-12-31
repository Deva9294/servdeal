import User from '../models/User.js';
import { sendNotificationEmail } from './emailService.js';
import { sendFirebasePush } from './firebaseAdminService.js';

/**
 * Deliver persisted booking/payment notifications to customer/provider contact
 * channels. In-app notification remains the source of truth; external delivery
 * failures never roll back a booking or payment transaction.
 */
export async function deliverNotificationChannels(notification) {
  const user = await User.findById(notification.user)
    .select('name email role emailNotificationsEnabled notificationsEnabled fcmTokens')
    .lean();

  if (!user) return { skipped: true, reason: 'recipient_not_found' };

  const title = String(notification.title || 'ServDeal notification').slice(0, 120);
  const body = String(notification.message || '').slice(0, 500);
  const tasks = [];

  if (['customer', 'provider', 'worker'].includes(user.role)
    && user.notificationsEnabled !== false && user.fcmTokens?.length) {
    tasks.push(
      sendFirebasePush({
        tokens: user.fcmTokens,
        title,
        body,
        link: notification.link,
        notificationId: String(notification._id),
      }).then(async (result) => {
        if (result.invalidTokens?.length) {
          await User.updateOne(
            { _id: user._id },
            { $pull: { fcmTokens: { $in: result.invalidTokens } } }
          );
        }
        return { channel: 'push', success: result.successCount > 0, ...result };
      }).catch((error) => {
        console.error('[Notification delivery] push failed', {
          notificationId: String(notification._id),
          code: String(error?.code || 'FCM_ERROR').slice(0, 40),
        });
        return { channel: 'push', success: false };
      })
    );
  }

  if (!['customer', 'provider'].includes(user.role)) {
    return Promise.all(tasks);
  }

  // Provider booking offers are operational alerts, not optional marketing.
  // Always email them even when the provider is logged out or has disabled
  // general email notifications. Other notification emails respect preferences.
  const isProviderBookingAlert = user.role === 'provider' && notification.type === 'booking';
  if (user.email && (isProviderBookingAlert || user.emailNotificationsEnabled !== false)) {
    const dashboardUrl = String(process.env.FRONTEND_URL || process.env.APP_URL || 'https://servdeal.in').replace(/\\/$/, '');
    const emailBody = isProviderBookingAlert
      ? `${body}\n\nOpen your ServDeal provider dashboard to review and respond: ${dashboardUrl}/provider/bookings`
      : body;
    tasks.push(
      sendNotificationEmail(user.email, title, emailBody)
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


  return Promise.all(tasks);
}
