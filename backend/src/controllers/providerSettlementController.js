import mongoose from 'mongoose';
import Booking from '../models/Booking.js';
import Provider from '../models/Provider.js';
import ProviderSettlement from '../models/ProviderSettlement.js';
import { calculateProviderSettlement } from '../services/providerSettlementService.js';
import { catchAsync } from '../utils/catchAsync.js';
import { AppError } from '../utils/AppError.js';

const toSnapshot = (booking, amounts) => ({
  booking: booking._id,
  provider: booking.provider,
  customer: booking.customer,
  ...amounts,
});

export const generateSettlement = catchAsync(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.bookingId)) throw new AppError('Invalid booking ID.', 400);
  const booking = await Booking.findById(req.params.bookingId).lean();
  if (!booking) throw new AppError('Booking not found.', 404);
  if (!booking.provider) throw new AppError('Booking has no assigned provider.', 409);
  const provider = await Provider.findById(booking.provider).select('_id');
  if (!provider) throw new AppError('Assigned provider profile not found.', 409);

  const amounts = calculateProviderSettlement(booking);
  if (!amounts.eligible) throw new AppError(`Settlement is not eligible: ${amounts.reason}.`, 409);

  try {
    const settlement = await ProviderSettlement.create(toSnapshot(booking, amounts));
    return res.status(201).json({ success: true, data: settlement });
  } catch (error) {
    if (error?.code !== 11000) throw error;
    const existing = await ProviderSettlement.findOne({ booking: booking._id });
    return res.json({ success: true, alreadyExists: true, data: existing });
  }
});

export const getAdminSettlements = catchAsync(async (req, res) => {
  const { status = 'all', page = 1, limit = 50 } = req.query;
  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 50));
  const filter = status === 'all' ? {} : { status };
  if (status !== 'all' && !['pending_approval', 'approved', 'paid', 'rejected'].includes(status)) {
    throw new AppError('Invalid settlement status.', 400);
  }
  const [data, total] = await Promise.all([
    ProviderSettlement.find(filter)
      .populate('provider', 'fullName shopName bankDetails user')
      .populate('booking', 'bookingId status finalAmount estimatedAmount')
      .sort('-createdAt').skip((safePage - 1) * safeLimit).limit(safeLimit).lean(),
    ProviderSettlement.countDocuments(filter),
  ]);
  res.json({ success: true, data, pagination: { page: safePage, limit: safeLimit, total, pages: Math.ceil(total / safeLimit) } });
});

export const getAdminSettlementSummary = catchAsync(async (req, res) => {
  const [summary] = await ProviderSettlement.aggregate([
    { $group: {
      _id: null,
      settlementCount: { $sum: 1 },
      grossCollected: { $sum: '$grossCollected' },
      refundedAmount: { $sum: '$refundedAmount' },
      netCollected: { $sum: '$netCollected' },
      platformCommission: { $sum: '$platformCommission' },
      gstOnCommission: { $sum: '$gstOnCommission' },
      providerPayable: { $sum: { $cond: [{ $ne: ['$status', 'rejected'] }, '$providerPayable', 0] } },
      paidProviderPayable: { $sum: { $cond: [{ $eq: ['$status', 'paid'] }, '$providerPayable', 0] } },
      pendingProviderPayable: { $sum: { $cond: [{ $in: ['$status', ['pending_approval', 'approved']] }, '$providerPayable', 0] } },
      pendingApprovalCount: { $sum: { $cond: [{ $eq: ['$status', 'pending_approval'] }, 1, 0] } },
      approvedCount: { $sum: { $cond: [{ $eq: ['$status', 'approved'] }, 1, 0] } },
      paidCount: { $sum: { $cond: [{ $eq: ['$status', 'paid'] }, 1, 0] } },
      rejectedCount: { $sum: { $cond: [{ $eq: ['$status', 'rejected'] }, 1, 0] } },
    } },
    { $project: { _id: 0 } },
  ]);
  res.json({ success: true, data: summary || {
    settlementCount: 0, grossCollected: 0, refundedAmount: 0, netCollected: 0,
    platformCommission: 0, gstOnCommission: 0, providerPayable: 0,
    paidProviderPayable: 0, pendingProviderPayable: 0,
    pendingApprovalCount: 0, approvedCount: 0, paidCount: 0, rejectedCount: 0,
  } });
});

export const approveSettlement = catchAsync(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw new AppError('Invalid settlement ID.', 400);
  const settlement = await ProviderSettlement.findOneAndUpdate(
    { _id: req.params.id, status: 'pending_approval' },
    { $set: { status: 'approved', approvedBy: req.user._id, approvedAt: new Date() } },
    { returnDocument: 'after', runValidators: true }
  );
  if (!settlement) throw new AppError('Pending settlement not found or already reviewed.', 409);
  res.json({ success: true, data: settlement });
});

export const rejectSettlement = catchAsync(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw new AppError('Invalid settlement ID.', 400);
  const notes = String(req.body?.notes || 'Settlement rejected').trim();
  if (!notes || notes.length > 1000) throw new AppError('Rejection notes must be 1–1000 characters.', 400);
  const settlement = await ProviderSettlement.findOneAndUpdate(
    { _id: req.params.id, status: 'pending_approval' },
    { $set: { status: 'rejected', approvedBy: req.user._id, approvedAt: new Date(), notes } },
    { returnDocument: 'after', runValidators: true }
  );
  if (!settlement) throw new AppError('Pending settlement not found or already reviewed.', 409);
  res.json({ success: true, data: settlement });
});

export const markSettlementPaid = catchAsync(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw new AppError('Invalid settlement ID.', 400);
  const payoutReference = String(req.body?.payoutReference || '').trim();
  if (payoutReference.length < 4 || payoutReference.length > 120) {
    throw new AppError('A valid manual bank/UPI payout reference (4–120 characters) is required.', 400);
  }
  const settlement = await ProviderSettlement.findOneAndUpdate(
    { _id: req.params.id, status: 'approved' },
    { $set: { status: 'paid', paidBy: req.user._id, paidAt: new Date(), payoutReference } },
    { returnDocument: 'after', runValidators: true }
  );
  if (!settlement) throw new AppError('Only an approved settlement can be marked paid.', 409);
  res.json({ success: true, data: settlement, message: 'Payout recorded. No bank transfer was initiated by ServDeal.' });
});

export const getMyProviderSettlements = catchAsync(async (req, res) => {
  const provider = await Provider.findOne({ user: req.user._id }).select('_id');
  if (!provider) throw new AppError('Provider profile not found.', 404);
  const data = await ProviderSettlement.find({ provider: provider._id })
    .select('-customer -approvedBy -paidBy')
    .sort('-createdAt').limit(100).lean();
  res.json({ success: true, data });
});
