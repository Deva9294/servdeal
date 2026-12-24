/**
 * ServDeal provider settlement policy.
 * Platform commission: 2% of net collected booking value.
 * GST: 18% on the platform commission (not on the provider's entire booking value).
 * This calculates ledger amounts only; it does not transfer funds or determine
 * whether ServDeal is registered/liable to collect GST for a particular supply.
 */
export const SETTLEMENT_POLICY = Object.freeze({
  commissionRate: 0.02,
  gstRateOnCommission: 0.18,
});

const money = (value) => {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) throw new Error('Settlement amounts must be finite and non-negative.');
  return Math.round((n + Number.EPSILON) * 100) / 100;
};

export const calculateProviderSettlement = (booking, policy = SETTLEMENT_POLICY) => {
  if (!booking || !['completed', 'paid'].includes(booking.status) || booking.otpVerifiedComplete !== true) {
    return { eligible: false, reason: 'booking_not_verified_complete' };
  }

  const commissionRate = Number(policy.commissionRate);
  const gstRateOnCommission = Number(policy.gstRateOnCommission);
  if (!Number.isFinite(commissionRate) || commissionRate < 0 || commissionRate > 1
    || !Number.isFinite(gstRateOnCommission) || gstRateOnCommission < 0 || gstRateOnCommission > 1) {
    throw new Error('Invalid settlement commission/GST policy.');
  }

  const total = money(booking.finalAmount ?? booking.estimatedAmount ?? 0);
  const advance = money(booking.advanceAmount || 0);
  const recordedAdvance = money(Number(booking.walletPaidAmount || 0) + Number(booking.onlinePaidAmount || 0));
  // Legacy bookings may have a paid advance flag without split wallet/gateway amounts.
  const advanceCollected = money(Math.min(total, recordedAdvance > 0
    ? recordedAdvance
    : (booking.advancePaymentStatus === 'paid' || booking.paymentStatus === 'paid' ? advance : 0)));
  // Calculate the remaining balance from actual advance collection, not the
  // originally requested advance, to avoid counting the same rupees twice.
  const finalCollected = booking.finalPaymentStatus === 'paid' ? money(Math.max(0, total - advanceCollected)) : 0;
  const collected = money(advanceCollected + finalCollected);
  const refunded = money(booking.refundedAmount || 0);
  const reserved = money(booking.refundReservedAmount || 0);

  if (advanceCollected < advance) {
    return { eligible: false, reason: 'advance_not_fully_collected', advanceCollected, advance };
  }
  if (collected < total) return { eligible: false, reason: 'customer_balance_not_fully_collected', collected, total };
  if (reserved > 0) return { eligible: false, reason: 'refund_pending', refundReservedAmount: reserved };

  const netCollected = money(collected - refunded);
  const commission = money(netCollected * commissionRate);
  const gstOnCommission = money(commission * gstRateOnCommission);
  const totalPlatformDeduction = money(commission + gstOnCommission);
  if (totalPlatformDeduction > netCollected) throw new Error('Platform deductions cannot exceed net collected funds.');

  return {
    eligible: true,
    currency: 'INR',
    grossCollected: collected,
    refundedAmount: refunded,
    netCollected,
    commissionRate,
    platformCommission: commission,
    gstRateOnCommission,
    gstOnCommission,
    totalPlatformDeduction,
    providerPayable: money(netCollected - totalPlatformDeduction),
  };
};
