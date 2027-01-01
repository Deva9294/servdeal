import mongoose from 'mongoose';
import Worker from '../models/Worker.js';
import Wallet from '../models/Wallet.js';
import WalletTransaction from '../models/WalletTransaction.js';
import WorkerPayout from '../models/WorkerPayout.js';
import Notification from '../models/Notification.js';
import { catchAsync } from '../utils/catchAsync.js';
import { AppError } from '../utils/AppError.js';
import { workerPayoutRequestFilter, workerPayoutFinalizeFilter } from '../utils/workerPayoutLock.js';

const money = (value) => Math.round((Number(value) + Number.EPSILON) * 100) / 100;
const makePayoutId = () => 'SDWK-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8).toUpperCase();

export const getMyWorkerPayouts = catchAsync(async (req, res) => {
  const worker = await Worker.findOne({ user: req.user._id }).select('_id');
  if (!worker) throw new AppError('Worker profile not found.', 404);
  const [payouts, wallet] = await Promise.all([
    WorkerPayout.find({ worker: worker._id }).select('-destination.accountNumber -destination.ifsc').sort('-createdAt').limit(100).lean(),
    Wallet.findOne({ user: req.user._id }).select('balance pendingBalance totalEarnings totalWithdrawn').lean(),
  ]);
  res.json({ success: true, data: { payouts, wallet: wallet || { balance: 0, pendingBalance: 0, totalEarnings: 0, totalWithdrawn: 0 } } });
});

export const requestWorkerPayout = catchAsync(async (req, res) => {
  const amount = money(Number(req.body.amount));
  if (!Number.isFinite(amount) || amount < 1 || amount > 1000000) throw new AppError('Payout amount must be between ₹1 and ₹10,00,000.', 400);
  const worker = await Worker.findOne({ user: req.user._id }).select('+bankDetails.accountNumber');
  if (!worker) throw new AppError('Worker profile not found.', 404);
  const bank = worker.bankDetails || {};
  const accountNumber = String(bank.accountNumber || '');
  const ifsc = String(bank.ifsc || '').toUpperCase();
  const upiId = String(bank.upiId || '');
  const useUpi = String(req.body.method || '').toLowerCase() === 'upi';
  if (useUpi ? !/^[\w.\-]{2,256}@[\w.-]{2,64}$/.test(upiId) : (!bank.accountName || !/^\d{9,18}$/.test(accountNumber) || !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc))) {
    throw new AppError('Add valid bank account details or a valid UPI ID before requesting payout.', 400);
  }
  if (bank.verificationStatus !== 'verified') throw new AppError('Your payout bank details must be verified by Admin first.', 403);
  const session = await mongoose.startSession();
  let payout;
  try {
    await session.withTransaction(async () => {
      const wallet = await Wallet.findOne({ user: req.user._id }).session(session);
      if (!wallet || Number(wallet.balance || 0) < amount) throw new AppError('Insufficient available wallet balance.', 409);
      const pending = await WorkerPayout.exists({ user: req.user._id, status: 'pending' }).session(session);
      if (pending) throw new AppError('You already have a pending payout request.', 409);
      const id = makePayoutId();
      const updated = await Wallet.findOneAndUpdate(
        workerPayoutRequestFilter(wallet._id, amount),
        { $inc: { balance: -amount, pendingBalance: amount }, $set: { workerPayoutPendingId: id } },
        { returnDocument: 'after', session }
      );
      if (!updated) {
        const latest = await Wallet.findById(wallet._id).select('+workerPayoutPendingId').session(session);
        if (latest?.workerPayoutPendingId) throw new AppError('You already have a pending payout request.', 409);
        throw new AppError('Wallet balance changed. Refresh and try again.', 409);
      }
      const tx = await WalletTransaction.create([{
        user: req.user._id, wallet: wallet._id, transactionId: id, amount,
        type: 'payout', status: 'pending', description: 'Worker payout request ' + id,
        metadata: { source: 'worker_payout_request', payoutId: id }, processedAt: new Date(),
      }], { session });
      const docs = await WorkerPayout.create([{
        payoutId: id, worker: worker._id, user: req.user._id, walletTransaction: tx[0]._id,
        amount, status: 'pending', payoutMethod: useUpi ? 'upi' : 'bank',
        destination: { accountName: bank.accountName || '', accountNumber: useUpi ? '' : accountNumber, ifsc: useUpi ? '' : ifsc, upiId: useUpi ? upiId : '', accountLast4: useUpi ? '' : accountNumber.slice(-4) },
      }], { session });
      payout = docs[0];
      await Notification.create([{ user: req.user._id, title: 'Worker payout request submitted', message: 'Your payout request for ₹' + amount.toFixed(2) + ' is pending Admin release.', type: 'payment', metadata: { payoutId: id, amount } }], { session });
    });
  } finally { await session.endSession(); }
  res.status(201).json({ success: true, data: { payoutId: payout.payoutId, amount: payout.amount, status: payout.status }, message: 'Payout request submitted. Amount reserved until Admin decision.' });
});

export const getAdminWorkerPayouts = catchAsync(async (req, res) => {
  const status = String(req.query.status || 'all');
  if (!['all', 'pending', 'released', 'rejected'].includes(status)) throw new AppError('Invalid payout status.', 400);
  const filter = status === 'all' ? {} : { status };
  const payouts = await WorkerPayout.find(filter).populate('worker', 'experienceYears skills').populate('user', 'name phone email').sort('-createdAt').limit(200).lean();
  res.json({ success: true, data: payouts });
});

export const releaseWorkerPayout = catchAsync(async (req, res) => {
  const reference = String(req.body.payoutReference || '').trim();
  if (reference.length < 4 || reference.length > 120) throw new AppError('Enter the actual bank/UPI UTR or payment reference (4–120 characters).', 400);
  const session = await mongoose.startSession();
  let payout;
  try {
    await session.withTransaction(async () => {
      const current = await WorkerPayout.findOneAndUpdate({ _id: req.params.id, status: 'pending' }, { $set: { status: 'released', payoutReference: reference, releasedAt: new Date(), releasedBy: req.user._id } }, { returnDocument: 'after', session });
      if (!current) throw new AppError('Payout is not pending or already processed.', 409);
      const wallet = await Wallet.findOne({ user: current.user }).session(session);
      if (!wallet || Number(wallet.pendingBalance || 0) < current.amount) throw new AppError('Payout wallet reservation could not be reconciled.', 409);
      const changed = await Wallet.updateOne(
        workerPayoutFinalizeFilter(wallet._id, current.payoutId, current.amount),
        { $inc: { pendingBalance: -current.amount, totalWithdrawn: current.amount }, $unset: { workerPayoutPendingId: 1 } },
        { session }
      );
      if (!changed.modifiedCount) throw new AppError('Payout balance could not be finalized.', 409);
      const tx = await WalletTransaction.updateOne({ _id: current.walletTransaction, status: 'pending' }, { $set: { status: 'success', processedAt: new Date(), 'metadata.payoutReference': reference } }, { session });
      if (!tx.modifiedCount) throw new AppError('Payout ledger was already processed.', 409);
      await Notification.create([{ user: current.user, title: 'Worker payout successful', message: 'Your payout of ₹' + current.amount.toFixed(2) + ' was released. Reference: ' + reference, type: 'payment', metadata: { payoutId: current.payoutId, payoutReference: reference } }], { session });
      payout = current;
    });
  } finally { await session.endSession(); }
  res.json({ success: true, data: { payoutId: payout.payoutId, amount: payout.amount, status: 'released', payoutReference: payout.payoutReference } });
});

export const rejectWorkerPayout = catchAsync(async (req, res) => {
  const reason = String(req.body.reason || '').trim();
  if (reason.length < 5 || reason.length > 500) throw new AppError('Enter a rejection reason (5–500 characters).', 400);
  const session = await mongoose.startSession();
  let payout;
  try {
    await session.withTransaction(async () => {
      const current = await WorkerPayout.findOneAndUpdate({ _id: req.params.id, status: 'pending' }, { $set: { status: 'rejected', rejectionReason: reason, rejectedAt: new Date(), rejectedBy: req.user._id } }, { returnDocument: 'after', session });
      if (!current) throw new AppError('Payout is not pending or already processed.', 409);
      const wallet = await Wallet.findOne({ user: current.user }).session(session);
      if (!wallet || Number(wallet.pendingBalance || 0) < current.amount) throw new AppError('Payout wallet reservation could not be reconciled.', 409);
      const changed = await Wallet.updateOne(
        workerPayoutFinalizeFilter(wallet._id, current.payoutId, current.amount),
        { $inc: { balance: current.amount, pendingBalance: -current.amount }, $unset: { workerPayoutPendingId: 1 } },
        { session }
      );
      if (!changed.modifiedCount) throw new AppError('Payout refund could not be restored.', 409);
      const tx = await WalletTransaction.updateOne({ _id: current.walletTransaction, status: 'pending' }, { $set: { status: 'cancelled', processedAt: new Date(), 'metadata.rejectionReason': reason } }, { session });
      if (!tx.modifiedCount) throw new AppError('Payout ledger was already processed.', 409);
      await WalletTransaction.create([{ user: current.user, wallet: wallet._id, transactionId: 'WORKER-PAYOUT-REFUND-' + current.payoutId, amount: current.amount, type: 'refund', status: 'success', description: 'Wallet refund for rejected worker payout ' + current.payoutId, metadata: { source: 'worker_payout_rejection', payoutId: current.payoutId }, processedAt: new Date() }], { session });
      await Notification.create([{ user: current.user, title: 'Worker payout rejected', message: 'Your payout request was rejected and ₹' + current.amount.toFixed(2) + ' was returned to your wallet. Reason: ' + reason, type: 'payment', metadata: { payoutId: current.payoutId, status: 'rejected' } }], { session });
      payout = current;
    });
  } finally { await session.endSession(); }
  res.json({ success: true, data: { payoutId: payout.payoutId, amount: payout.amount, status: 'rejected', walletRefunded: payout.amount } });
});
