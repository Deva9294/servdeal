import mongoose from 'mongoose';

const supportTicketSchema = new mongoose.Schema({
  ticketId: { type: String, unique: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  booking: { type: mongoose.Schema.Types.ObjectId, ref: 'Booking', default: null, index: true },
  subject: { type: String, trim: true, required: true, maxlength: 160 },
  message: { type: String, trim: true, required: true, maxlength: 4000 },
  category: { type: String, enum: ['general', 'booking', 'payment', 'refund', 'provider', 'customer_safety', 'quality', 'other'], default: 'general' },
  priority: { type: String, enum: ['low', 'medium', 'high'], default: 'medium' },
  status: { type: String, enum: ['open', 'in_progress', 'resolved', 'closed'], default: 'open' },
  assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  resolutionNote: { type: String, maxlength: 2000, default: '' },
  replies: [{
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    message: { type: String, trim: true, required: true, maxlength: 4000 },
    createdAt: { type: Date, default: Date.now },
  }],
  auditLog: [{
    actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    action: { type: String, enum: ['created', 'reply_added', 'status_changed', 'priority_changed', 'assigned', 'resolved'], required: true },
    note: { type: String, maxlength: 1000, default: '' },
    createdAt: { type: Date, default: Date.now },
  }],
}, { timestamps: true });

supportTicketSchema.pre('save', function (next) {
  if (!this.ticketId) this.ticketId = `TK${new mongoose.Types.ObjectId().toString().slice(-8).toUpperCase()}`;
  next();
});
supportTicketSchema.index({ user: 1, createdAt: -1 });
supportTicketSchema.index({ status: 1, priority: -1, createdAt: 1 });

export default mongoose.model('SupportTicket', supportTicketSchema);
