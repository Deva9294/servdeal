import mongoose from 'mongoose';

const kycDocSchema = new mongoose.Schema({
  type: { type: String, enum: ['aadhaar', 'pan', 'driving_license', 'udyam', 'skill_certificate', 'shop_license'], required: true },
  url: { type: String, required: true },
  number: String,
  status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' },
  uploadedAt: { type: Date, default: Date.now },
});

const servicePricingSchema = new mongoose.Schema({ service: { type: mongoose.Schema.Types.ObjectId, ref: 'Service', required: true }, serviceFee: { type: Number, min: 0, max: 100000, default: 0 }, labourCharge: { type: Number, min: 0, max: 100000, default: 0 } }, { _id: false });

const providerSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },

    // Identity
    fullName: { type: String, trim: true },
    shopName: { type: String, trim: true },
    phone: { type: String, trim: true },
    mobileVerified: { type: Boolean, default: false },
    profilePicture: { type: String, default: '' },

    // Categories (multi-select)
    categories: [{ type: String }],

    // KYC Documents
    kycDocuments: [kycDocSchema],

    // Bio & Skills
    bio: { type: String, maxlength: 1000 },
    skills: [String],
    experienceYears: { type: Number, default: 0 },

    // Verification
    verificationStatus: {
      type: String,
      enum: ['pending_verification', 'verified', 'rejected', 'suspended'],
      default: 'pending_verification',
    },
    rejectionReason: { type: String, maxlength: 500 },
    verifiedAt: Date,

    // Location (auto-fetched via GPS)
    currentLocation: {
      type: { type: String, enum: ['Point'], default: 'Point' },
      coordinates: { type: [Number], required: true, default: [0, 0] }, // [lng, lat]
    },
    shopLocationVerificationStatus: { type: String, enum: ['pending', 'verified', 'rejected'], default: 'pending' },
    shopLocationVerifiedAt: Date,
    shopLocationChangeRequest: {
      coordinates: { type: [Number] },
      requestedAt: Date,
      status: { type: String, enum: ['pending', 'approved', 'rejected'] },
      reason: String,
    },
    // Moving GPS is separate from the permanent shop pin.
    liveLocation: { lat: Number, lng: Number, updatedAt: Date },
    locationUpdatedAt: { type: Date, default: Date.now },

    // Availability
    isOnline: { type: Boolean, default: false },
    settings: { type: mongoose.Schema.Types.Mixed, default: {} },
    lastOnlineAt: Date,
    availability: {
      monday: { enabled: Boolean, slots: [String] },
      tuesday: { enabled: Boolean, slots: [String] },
      wednesday: { enabled: Boolean, slots: [String] },
      thursday: { enabled: Boolean, slots: [String] },
      friday: { enabled: Boolean, slots: [String] },
      saturday: { enabled: Boolean, slots: [String] },
      sunday: { enabled: Boolean, slots: [String] },
    },

    // Bank
    bankDetails: {
      accountName: String,
      accountNumber: String,
      ifsc: String,
      upiId: String,
    },

    // Stats
    rating: { type: Number, default: 0, min: 0, max: 5 },
    reviewCount: { type: Number, default: 0 },
    completedJobs: { type: Number, default: 0 },
    cancelledJobs: { type: Number, default: 0 },
    totalJobRequests: { type: Number, default: 0 },
    acceptedJobs: { type: Number, default: 0 },
    avgResponseTimeMinutes: { type: Number, default: 0 },
    customerSatisfactionScore: { type: Number, default: 0 },

    // Legacy / compatibility
    businessName: String,
    city: String,
    services: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Service' }],
    serviceRadiusKm: { type: Number, default: 20 },
    // Provider-managed travel pricing, in INR per kilometre.
    travelRatePerKm: { type: Number, default: 0, min: 0, max: 1000 },
    labourCharge: { type: Number, default: 0, min: 0, max: 100000 },
    servicePricing: { type: [servicePricingSchema], default: [] },
    shopPhoto: { type: String, default: '' },
    shopAddress: {
      line1: String,
      city: String,
      state: String,
      pincode: String,
    },
  },
  { timestamps: true }
);

providerSchema.index({ currentLocation: '2dsphere' });
providerSchema.index({ verificationStatus: 1, categories: 1 });

export default mongoose.model('Provider', providerSchema);
