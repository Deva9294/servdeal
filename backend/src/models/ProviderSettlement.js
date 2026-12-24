import mongoose from 'mongoose';

const providerSettlementSchema = new mongoose.Schema({
  booking: { type: mongoose.Schema.Types.ObjectId, ref: 'Booking', required: true, unique: true, index: true },
  provider: { type: mongoose.Schema.Types.ObjectId, ref: 'Provider', required: true, index: true },
  customer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  currency: { type: String, default: 'INR' },
  grossCollected: { type: Number, required: true, min: 0 },
  refundedAmount: { type: Number, default: 0, min: 0 },
  netCollected: { type: Number, required: true, min: 0 },
  commissionRate: { type: Number, required: true, min: 0, max: 1 },
  platformCommission: { type: Number, required: true, min: 0 },
  gstRateOnCommission: { type: Number, required: true, min: 0, max: 1 },
  gstOnCommission: { type: Number, required: true, min: 0 },
  totalPlatformDeduction: { type: Number, required: true, min: 0 },
  providerPayable: { type: Number, required: true, min: 0 },
  status: { type: String, enum: ['pending_approval', 'approved', 'paid', 'rejected'], default: 'pending_approval', index: true },
  approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  approvedAt: Date,
  paidBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  paidAt: Date,
  payoutReference: { type: String, trim: true, maxlength: 120 },
  notes: { type: String, trim: true, maxlength: 1000 },
}, { timestamps: true });

providerSettlementSchema.index({ provider:  1, status: 1, createdAt: -1 });
export default mongoose.model('ProviderSettlement', providerSettlementSchema);
