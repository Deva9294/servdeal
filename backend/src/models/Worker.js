import mongoose from 'mongoose';

const workerSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    skills: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Skill' }],
    experienceYears: { type: Number, default: 0, min: 0 },
    experienceSummary: { type: String, maxlength: 2000, default: '' },
    experienceStartedAt: { type: Date, default: null },
    experienceProofStatus: { type: String, enum: ['self-declared', 'pending-review', 'verified'], default: 'self-declared' },
    experienceProofUrls: { type: [String], default: [] },
    completedWorkCount: { type: Number, default: 0, min: 0 },
    workCategories: { type: [String], default: [] },
    bio: { type: String, maxlength: 1000, default: '' },
    profilePicture: { type: String, default: '' },
    address: { line1: { type: String, trim: true, maxlength: 200, default: '' }, line2: { type: String, trim: true, maxlength: 200, default: '' }, landmark: { type: String, trim: true, maxlength: 120, default: '' }, city: { type: String, trim: true, maxlength: 100, default: '' }, district: { type: String, trim: true, maxlength: 100, default: '' }, state: { type: String, trim: true, maxlength: 100, default: '' }, pincode: { type: String, trim: true, maxlength: 6, default: '' } },
    kycDocuments: [{ type: { type: String, enum: ['aadhaar', 'pan', 'photo', 'address-proof', 'skill-certificate', 'other'], required: true }, url: { type: String, required: true }, lastFour: { type: String, maxlength: 4, default: '' }, status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' }, rejectionReason: { type: String, maxlength: 300, default: '' }, uploadedAt: { type: Date, default: Date.now } }],
    bankDetails: { accountName: { type: String, trim: true, maxlength: 100, default: '' }, accountNumber: { type: String, select: false, default: '' }, ifsc: { type: String, uppercase: true, trim: true, default: '' }, upiId: { type: String, trim: true, default: '' }, verificationStatus: { type: String, enum: ['not-submitted', 'pending', 'verified', 'rejected'], default: 'not-submitted' } },
    locationUpdatedAt: { type: Date, default: null },
    locationVerificationStatus: { type: String, enum: ['pending', 'verified', 'rejected'], default: 'pending', index: true },
    locationVerifiedAt: { type: Date, default: null },
    locationVerifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    pendingLocation: {
      type: { type: String, enum: ['Point'] },
      coordinates: { type: [Number], default: undefined },
    },
    liveLocation: {
      type: { type: String, enum: ['Point'] },
      coordinates: { type: [Number], default: undefined },
    },
    lastOnlineAt: { type: Date, default: null, index: true },
    expectedDailyWage: { type: Number, default: 0, min: 0 },
    expectedMonthlySalary: { type: Number, default: 0, min: 0 },
    availabilityType: {
      type: String,
      enum: ['daily', 'weekly', 'monthly', 'part-time', 'full-time'],
      default: 'daily',
    },
    availableForWork: { type: Boolean, default: true },
    availability: { type: mongoose.Schema.Types.Mixed, default: {} },
    workingRadiusKm: { type: Number, default: 10, min: 1, max: 100 },
    location: {
      type: { type: String, enum: ['Point'] },
      coordinates: { type: [Number], default: undefined }, // populated only from worker-approved GPS
    },
    documents: {
      aadhaarNumber: String,
      panNumber: String,
      aadhaarUrl: String,
      panUrl: String,
    },
    portfolioUrls: [String],
    certificates: [String],
    badges: [
      {
        badge: { type: mongoose.Schema.Types.ObjectId, ref: 'Badge' },
        awardedAt: { type: Date, default: Date.now },
        verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      },
    ],
    verificationStatus: {
      type: String,
      enum: ['pending', 'verified', 'rejected'],
      default: 'pending',
    },
    trustScore: { type: Number, default: 0, min: 0, max: 100 },
    ratingAvg: { type: Number, default: 0, min: 0, max: 5 },
    ratingCount: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true }
);

workerSchema.index({ location: '2dsphere' });
workerSchema.index({ pendingLocation: '2dsphere' });
workerSchema.index({ liveLocation: '2dsphere' });
workerSchema.index({ skills: 1, availableForWork: 1 });

export default mongoose.model('Worker', workerSchema);


