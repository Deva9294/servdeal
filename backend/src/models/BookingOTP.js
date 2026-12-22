import mongoose from 'mongoose';

const bookingOTPSchema = new mongoose.Schema(
  {
    booking: { type: mongoose.Schema.Types.ObjectId, ref: 'Booking', required: true, unique: true },
    startOTP: { type: String, maxlength: 64, select: false },
    startOTPExpires: Date,
    startOTPVerified: { type: Boolean, default: false },
    startOTPVerifiedAt: Date,
    completeOTP: { type: String, maxlength: 64, select: false },
    completeOTPExpires: Date,
    completeOTPVerified: { type: Boolean, default: false },
    completeOTPVerifiedAt: Date,
  },
  { timestamps: true }
);

export default mongoose.model('BookingOTP', bookingOTPSchema);
