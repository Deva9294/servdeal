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

const employerSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    companyName: { type: String, trim: true },
    employerType: {
      type: String,
      enum: ['individual', 'business', 'contractor', 'industry'],
      default: 'individual',
    },
    verificationStatus: {
      type: String,
      enum: ['pending', 'verified', 'rejected'],
      default: 'pending',
    },
    location: { type: geoPointSchema, default: undefined },
    ratingAvg: { type: Number, default: 0, min: 0, max: 5 },
    ratingCount: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true }
);

employerSchema.index({ location: '2dsphere' });

export default mongoose.model('Employer', employerSchema);


