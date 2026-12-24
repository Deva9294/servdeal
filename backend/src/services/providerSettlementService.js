/**
 * Server-side settlement calculation. This module deliberately does not choose
 * a platform commission: callers must supply the approved fee rate/amount.
 * No money is moved here; it only determines whether a booking is eligible.
 */
const money = (value) => {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) throw new Error('Settlement amounts must be finite and non-negative.');
  return Math.round(n * 100) / 100;
};

export const calculateProviderSettlement = (booking, { platformFee = undefined } = {}) => {
  if (!booking || !['completed', 'paid'].includes(booking.status) || booking.otpVerifiedComplete !== true) {
    return { eligible: false, reason: 'booking_not_verified_complete' };
  }
  if (platformFee === undefined) throw new Error('An approved platform fee is required before calculating provider net payout.');

  const total = money(booking.finalAmount ?? booking.estimatedAmount ?? 0);
  const advance = money(booking.advanceAmount || 0);
  const advanceCollected = money(
    Number(booking.walletPaidAmount || 0) + Number(booking.onlinePaidAmount || 0)
  );
  const finalCollected = booking.finalPaymentStatus === 'paid'
    ? money(Math.max(0, total - advance))
    : 0;
  const collected = money(advanceCollected + finalCollected);
  const refunded = money(booking.refundedAmount || 0);
  const reserved = money(booking.refundReservedAmount || 0);
  if (booking.advancePaymentStatus !== 'paid' && advanceCollected < advance) {
    return { eligible: false, reason: 'advance_not_fully_collected' };
  }
  if (collected < total) return { eligible: false, reason: 'customer_balance_not_fully_collected', collected, total };
  if (reserved > 0) return { eligible: false, reason: 'refund_pending', refundReservedAmount: reserved };
  const fee = money(platformFee);
  if (fee > collected - refunded) throw new Error('Platform fee cannot exceed net collected funds.');
  const netCollected = money(collected - refunded);
  return {
    eligible: true,
    currency: 'INR',
    grossCollected: collected,
    refundedAmount: refunded,
    platformFee: fee,
    providerPayable: money(netCollected - fee),
  };
};
