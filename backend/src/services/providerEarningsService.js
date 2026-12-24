import mongoose from 'mongoose';
import Booking from '../models/Booking.js';
import Provider from '../models/Provider.js';
import Wallet from '../models/Wallet.js';
import WalletTransaction from '../models/WalletTransaction.js';
import Notification from '../models/Notification.js';

const money = (value) => Math.round((Math.max(0, Number(value) || 0) + Number.EPSILON) * 100) / 100;
const transactionIdFor = (bookingId) => `PROVIDER-EARNING-${String(bookingId)}`;

export const getBookingCollectedAmount = (booking) => {
  const total = money(booking.finalAmount ?? booking.estimatedAmount);
  const recordedAdvance = money(booking.walletPaidAmount) + money(booking.onlinePaidAmount);
  const advance = Math.min(total, recordedAdvance > 0
    ? recordedAdvance
    : (booking.advancePaymentStatus === 'paid' || booking.paymentStatus === 'paid' ? money(booking.advanceAmount) : 0));
  const final = booking.finalPaymentStatus === 'paid' ? money(Math.max(0, total - advance)) : 0;
  return { total, advance, final, collected: money(advance + final) };
};

/**
 * Credits provider's withdrawable earnings once, only after OTP completion and
 * full customer collection. Wallet + immutable ledger + booking marker commit
 * in one Mongo transaction. GST is calculated only on ServDeal commission.
 */
export const creditProviderEarningForBooking = async (bookingId) => {
  if (!mongoose.isValidObjectId(bookingId)) return { credited: false, reason: 'invalid_booking' };
  const session = await mongoose.startSession();
  let outcome = { credited: false, reason: 'not_eligible' };
  try {
    await session.withTransaction(async () => {
      const booking = await Booking.findById(bookingId).session(session);
      if (!booking || !booking.provider || !['completed', 'paid'].includes(booking.status) || booking.otpVerifiedComplete !== true) return;
      const amounts = getBookingCollectedAmount(booking);
      if (amounts.total <= 0 || amounts.collected < amounts.total || money(booking.refundReservedAmount) > 0) return;
      const existing = await WalletTransaction.findOne({ transactionId: transactionIdFor(booking._id) }).session(session);
      if (existing) { outcome = { credited: false, duplicate: true, transactionId: existing.transactionId }; return; }

      const provider = await Provider.findById(booking.provider).session(session);
      if (!provider) return;
      const commissionRate = Math.min(1, Math.max(0, Number(process.env.SERVDEAL_PROVIDER_COMMISSION_RATE ?? 0.02)));
      const gstRate = Math.min(1, Math.max(0, Number(process.env.SERVDEAL_COMMISSION_GST_RATE ?? 0.18)));
      const commission = money(amounts.collected * commissionRate);
      const gst = money(commission * gstRate);
      const refunded = money(booking.refundedAmount);
      const netBase = money(Math.max(0, amounts.collected - refunded));
      const netCommission = money(netBase * commissionRate);
      const netGst = money(netCommission * gstRate);
      const payable = money(Math.max(0, netBase - netCommission - netGst));
      if (payable <= 0) return;

      let wallet = await Wallet.findOne({ user: provider.user }).session(session);
      if (!wallet) {
        const created = await Wallet.create([{ user: provider.user, role: 'provider', balance: 0 }], { session });
        wallet = created[0];
      }
      const updated = await Wallet.findOneAndUpdate(
        { _id: wallet._id },
        { $inc: { balance: payable, totalEarnings: payable } },
        { returnDocument: 'after', session }
      );
      const txnId = transactionIdFor(booking._id);
      await WalletTransaction.create([{
        user: provider.user, wallet: updated._id, transactionId: txnId, amount: payable,
        type: 'credit', status: 'success', description: `Net service earning for booking ${booking.bookingId}`,
        metadata: {
          source: 'provider_service_earning', bookingId: String(booking._id),
          grossCollected: amounts.collected, refundedAmount: refunded, netCollected: netBase,
          commissionRate, platformCommission: netCommission, gstRateOnCommission: gstRate,
          gstOnCommission: netGst, totalPlatformDeduction: money(netCommission + netGst),
          providerPayable: payable, currency: 'INR',
        }, processedAt: new Date(),
      }], { session });
      await Notification.create([{
        user: provider.user, title: 'Service earning added',
        message: `₹${payable.toFixed(2)} net earning for booking ${booking.bookingId} has been added to your withdrawable wallet.`,
        type: 'payment', metadata: { bookingId: String(booking._id), amount: payable, transactionId: txnId },
      }], { session });
      outcome = { credited: true, amount: payable, balance: updated.balance, commission: netCommission, gst: netGst, transactionId: txnId };
    });
  } finally { await session.endSession(); }
  return outcome;
};
