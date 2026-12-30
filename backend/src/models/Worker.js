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
workerSchema.index({ skills: 1, availableForWork: 1 });

export default mongoose.model('Worker', workerSchema);


