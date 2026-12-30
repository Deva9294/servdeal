import mongoose from 'mongoose';

const dealCoinTransactionSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  booking: { type: mongoose.Schema.Types.ObjectId, ref: 'Booking', required: true, index: true },
  transactionId: { type: String, required: true, unique: true },
  coins: { type: Number, required: true, min: 1 },
  type: { type: String, enum: ['credit', 'debit', 'refund'], default: 'credit', required: true },
  status: { type: String, enum: ['success'], default: 'success', required: true },
  description: { type: String, default: 'Deal Coins transaction' },
  metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
  processedAt: { type: Date, default: Date.now },
}, { timestamps: true });

dealCoinTransactionSchema.index({ user: 1, createdAt: -1 });
dealCoinTransactionSchema.index({ booking: 1, type: 1 }, { unique: true });

export default mongoose.model('DealCoinTransaction', dealCoinTransactionSchema);
