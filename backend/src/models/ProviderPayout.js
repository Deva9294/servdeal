import mongoose from 'mongoose';

const providerPayoutSchema = new mongoose.Schema({
  payoutId: { type: String, required: true, unique: true, index: true },
  provider: { type: mongoose.Schema.Types.ObjectId, ref: 'Provider', required: true, index: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  walletTransaction: { type: mongoose.Schema.Types.ObjectId, ref: 'WalletTransaction', required: true },
  amount: { type: Number, required: true, min: 0.01 },
  status: { type: String, enum: ['pending', 'released', 'rejected'], default: 'pending', index: true },
  payoutMethod: { type: String, enum: ['bank', 'upi'], required: true },
  destination: {
    accountName: String,
    accountNumber: String,
    ifsc: String,
    upiId: String,
    accountLast4: String,
  },
  requestedAt: { type: Date, default: Date.now },
  releasedAt: Date,
  releasedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  payoutReference: { type: String, trim: true, maxlength: 120 },
  rejectionReason: { type: String, trim: true, maxlength: 500 },
  rejectedAt: Date,
  rejectedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

providerPayoutSchema.index({ provider: 1, createdAt: -1 });
providerPayoutSchema.index({ status: 1, createdAt: -1 });
export default mongoose.model('ProviderPayout', providerPayoutSchema);
