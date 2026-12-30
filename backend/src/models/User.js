import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const addressSchema = new mongoose.Schema(
  {
    label: { type: String, default: 'Home' },
    line1: String,
    line2: String,
    city: String,
    state: String,
    pincode: String,
    lat: Number,
    lng: Number,
    isDefault: { type: Boolean, default: false },
  },
  { _id: true }
);

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true },
    googleId: { type: String, unique: true, sparse: true },
    phone: { type: String, required: true, unique: true },
    password: { type: String, select: false },
    role: {
      type: String,
      enum: ['customer', 'provider', 'worker', 'employer', 'employee', 'admin', 'superadmin'],
      default: 'customer',
    },
    avatar: String,
    identityCardSignature: { type: String, trim: true, maxlength: 80, default: '' },
    identityCardIssuedAt: { type: Date, default: null },
    isVerified: { type: Boolean, default: false },
    isBlocked: { type: Boolean, default: false },
    deletedAt: { type: Date, default: null },
    deletedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    otp: { type: String, select: false },
    otpExpires: { type: Date, select: false },
    otpAttempts: { type: Number, default: 0, min: 0, max: 5, select: false },
    otpLockedUntil: { type: Date, default: null, select: false },
    refreshToken: { type: String, select: false },
    addresses: [addressSchema],
    walletBalance: { type: Number, default: 0 },
    referralCode: { type: String, unique: true, sparse: true },
    referredBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    loyaltyPoints: { type: Number, default: 0 },
    // Transactional write-lock version for concurrent Deal Coins redemptions.
    dealCoinLedgerVersion: { type: Number, default: 0, select: false },
    preferredLanguage: { type: String, default: 'en' },
    city: { type: String, trim: true, default: '' },
    state: { type: String, trim: true, default: '' },
    notificationsEnabled: { type: Boolean, default: true },
    emailNotificationsEnabled: { type: Boolean, default: true },
    themePreference: { type: String, enum: ['light', 'dark', 'system'], default: 'light' },
    fcmToken: String, // legacy single-device token; retained for backward compatibility
    fcmTokens: { type: [String], default: [] },
    location: {
      lat: { type: Number },
      lng: { type: Number },
    },
  },
  { timestamps: true }
);

// Mongoose 9 save middleware uses promises; callback-style next is not passed.
userSchema.pre('save', async function hashPassword() {
  if (!this.isModified('password') || !this.password) return;
  this.password = await bcrypt.hash(this.password, 12);
});

userSchema.methods.comparePassword = async function (candidate) {
  return bcrypt.compare(candidate, this.password);
};

export default mongoose.model('User', userSchema);
