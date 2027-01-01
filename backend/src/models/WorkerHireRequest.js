import mongoose from 'mongoose';

const workerHireRequestSchema = new mongoose.Schema({
  customer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  worker: { type: mongoose.Schema.Types.ObjectId, ref: 'Worker', required: true, index: true },
  skill: { type: mongoose.Schema.Types.ObjectId, ref: 'Skill', required: true },
  title: { type: String, required: true, trim: true, maxlength: 120 },
  description: { type: String, trim: true, maxlength: 2000, default: '' },
  workType: { type: String, enum: ['one-time', 'daily', 'weekly', 'monthly', 'part-time', 'full-time'], default: 'one-time' },
  budget: { type: Number, min: 0, max: 10000000, default: 0 },
  city: { type: String, trim: true, maxlength: 100, default: '' },
  location: {
    type: { type: String, enum: ['Point'], default: 'Point' },
    coordinates: { type: [Number], required: true },
  },
  status: { type: String, enum: ['pending', 'accepted', 'declined', 'cancelled', 'completed'], default: 'pending', index: true },
  respondedAt: { type: Date, default: null },
}, { timestamps: true });

workerHireRequestSchema.index({ location: '2dsphere' });
workerHireRequestSchema.index({ customer: 1, createdAt: -1 });
workerHireRequestSchema.index({ worker: 1, status: 1, createdAt: -1 });

export default mongoose.model('WorkerHireRequest', workerHireRequestSchema);
