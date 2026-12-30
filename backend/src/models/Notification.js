import mongoose from 'mongoose';
import { deliverNotificationChannels } from '../services/notificationDeliveryService.js';

const notificationSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    title: String,
    message: String,
    type: { type: String, enum: ['booking', 'payment', 'system', 'chat', 'promo', 'badge', 'job_alert', 'team', 'training', 'tool', 'referral', 'matching', 'reward'] },
    link: String,
    isRead: { type: Boolean, default: false },
    metadata: mongoose.Schema.Types.Mixed,
  },
  { timestamps: true }
);

// Dispatch email/SMS only for newly-created notification records. Updates such as
// mark-as-read must not send another external message.
notificationSchema.pre('save', function rememberNewNotification() {
  this.$locals.dispatchChannelsAfterSave = this.isNew;
});

notificationSchema.post('save', function dispatchExternalChannels(doc) {
  if (!doc.$locals.dispatchChannelsAfterSave) return;
  void deliverNotificationChannels(doc).catch((error) => {
    console.error('[Notification delivery] dispatcher failed', {
      notificationId: String(doc._id),
      code: String(error?.code || 'DELIVERY_ERROR').slice(0, 40),
    });
  });
});

export default mongoose.model('Notification', notificationSchema);
