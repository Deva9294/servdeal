import mongoose from 'mongoose';

const geoPointSchema = new mongoose.Schema(
  {
    type: { type: String, enum: ['Point'], required: true },
    coordinates: {
      type: [Number],
      required: true,
      validate: { validator: (value) => Array.isArray(value) && value.length === 2, message: 'GeoJSON Point requires [longitude, latitude].' },
    },
  },
  { _id: false }
);

const workerSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    skills: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Skill' }],
    experienceYears: { type: Number, default: 0, min: 0 },
    expectedDailyWage: { type: Number, default: 0, min: 0 },
    expectedMonthlySalary: { type: Number, default: 0, min: 0 },
    availabilityType: {
      type: String,
      enum: ['daily', 'weekly', 'monthly', 'part-time', 'full-time'],
      default: 'daily',
    },
    availableForWork: { type: Boolean, default: true },
    workingRadiusKm: { type: Number, default: 10, min: 1, max: 100 },
    location: { type: geoPointSchema, default: undefined },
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


