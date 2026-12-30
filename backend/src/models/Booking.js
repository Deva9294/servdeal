import mongoose from 'mongoose';

const timelineSchema = new mongoose.Schema({
  status: String,
  note: String,
  at: { type: Date, default: Date.now },
});

const bookingSchema = new mongoose.Schema(
  {
    bookingId: { type: String, unique: true },
    customer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    provider: { type: mongoose.Schema.Types.ObjectId, ref: 'Provider' },
    service: { type: mongoose.Schema.Types.ObjectId, ref: 'Service', required: true },
    category: { type: String, required: true },

    // Scheduling
    scheduledAt: { type: Date, required: true },
    timeSlot: { type: String }, // e.g., "10:00-11:00"
    address: {
      line1: String,
      city: String,
      state: String,
      pincode: String,
      lat: Number,
      lng: Number,
    },

    // Status flow: pending -> upcoming -> in_progress -> completed -> paid
    status: {
      type: String,
      enum: ['pending', 'upcoming', 'on_the_way', 'arrived', 'in_progress', 'completed', 'paid', 'cancelled'],
      default: 'pending',
    },

    // Customer-facing soft deletion; financial and audit records remain immutable.
    deletedAt: { type: Date, default: null },
    deletedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    deletionReason: { type: String, maxlength: 300 },

    // Customer description at booking time
    customerNotes: { type: String, maxlength: 2000 },
    voiceNoteUrl: { type: String },

    // Provider enters final amount after job completion
    estimatedAmount: { type: Number, default: 0 },
    travelDistanceKm: { type: Number, default: 0 },
    travelRatePerKm: { type: Number, default: 0 },
    travelCharge: { type: Number, default: 0 },
    labourCharge: { type: Number, default: 0 },
    estimatedPartsAmount: { type: Number, default: 0 },
    advanceAmount: { type: Number, default: 0 },
    // Atomic refund reservations and cumulative completed refunds.
    refundReservedAmount: { type: Number, default: 0, min: 0 },
    refundedAmount: { type: Number, default: 0, min: 0 },
    walletPaidAmount: { type: Number, default: 0 },
    onlinePaidAmount: { type: Number, default: 0 },
    dealCoinsRedeemed: { type: Number, default: 0, min: 0 },
    dealCoinDiscountAmount: { type: Number, default: 0, min: 0 },
    pricingBreakdown: { type: mongoose.Schema.Types.Mixed, default: {} },
    finalAmount: { type: Number },
    providerNotes: { type: String, maxlength: 1000 },
    workPhotos: [{ type: String, trim: true }],

    // Payment (post-service via PayU)
    paymentMethod: {
      type: String,
      enum: ['payu', 'upi', 'cod'],
      default: 'payu',
    },
    paymentStatus: {
      type: String,
      enum: ['pending', 'paid', 'failed', 'refunded'],
      default: 'pending',
    },
    // Keep the advance and post-service balance separate; paymentStatus remains
    // the advance flag for compatibility with provider booking visibility.
    advancePaymentStatus: {
      type: String,
      enum: ['pending', 'paid', 'failed', 'refunded'],
      default: 'pending',
    },
    finalPaymentStatus: {
      type: String,
      enum: ['pending', 'paid', 'failed', 'refunded'],
      default: 'pending',
    },
    payuPaymentLink: { type: String },
    payuTxnId: { type: String },

    // One-time customer confirmation flags for the legacy OTP endpoints.
    otpVerifiedStart: { type: Boolean, default: false },
    otpVerifiedComplete: { type: Boolean, default: false },

    // Timeline & tracking
    timeline: [timelineSchema],
    providerLocation: {
      lat: Number,
      lng: Number,
      updatedAt: Date,
    },
    etaMinutes: Number,

    // Review after payment
    customerRating: { type: Number, min: 1, max: 5 },
    customerReview: { type: String, maxlength: 1000 },
    providerRating: { type: Number, min: 1, max: 5 },
  },
  { timestamps: true }
);

bookingSchema.pre('save', function generateBookingId() {
  if (!this.bookingId) {
    this.bookingId = `BK${Date.now().toString().slice(-6)}`;
  }
});

// Prevent double booking for same provider + timeSlot + scheduledAt date
bookingSchema.index({ provider: 1, scheduledAt: 1, timeSlot: 1 });
bookingSchema.index({ customer: 1, status: 1 });
bookingSchema.index({ provider: 1, status: 1 });

export default mongoose.model('Booking', bookingSchema);
