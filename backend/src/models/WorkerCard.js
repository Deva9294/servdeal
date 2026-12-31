import mongoose from 'mongoose';

const workerCardSchema = new mongoose.Schema(
  {
    worker: { type: mongoose.Schema.Types.ObjectId, ref: 'Worker', required: true, unique: true },
    cardId: { type: String, unique: true, required: true },
    name: { type: String, required: true },
    photo: String,
    email: String,
    phone: String,
    signature: String,
    skills: [{ type: String }],
    qrCode: String,
    issueDate: { type: Date, default: Date.now },
    expiryDate: Date,
    verified: { type: Boolean, default: false },
    verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    verificationDate: Date,
    rating: { type: Number, default: 0, min: 0, max: 5 },
    totalJobs: { type: Number, default: 0 },
    trustScore: { type: Number, default: 0, min: 0, max: 100 },
    emergencyContact: String,
    bloodGroup: String,
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

// Indexes auto-created by unique: true on worker and cardId fields

export default mongoose.model('WorkerCard', workerCardSchema);
