import mongoose from 'mongoose';

const pendingPhoneOtpSchema = new mongoose.Schema({
  phone: { type: String, required: true, unique: true },
  otpHash: { type: String, required: true },
  expiresAt: { type: Date, required: true, index: { expires: 0 } },
  attempts: { type: Number, default: 0, min: 0, max: 5 },
}, { timestamps: true });

export default mongoose.model('PendingPhoneOTP', pendingPhoneOtpSchema);
