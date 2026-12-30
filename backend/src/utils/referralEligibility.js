export const isBookingFullyPaidForReferral = (booking) => {
  if (!booking || booking.status !== 'completed') return false;
  if (booking.advancePaymentStatus !== 'paid' || booking.paymentStatus !== 'paid') return false;

  const total = Number(booking.finalAmount ?? booking.estimatedAmount ?? 0);
  const advance = Number(booking.advanceAmount || 0);
  if (!Number.isFinite(total) || !Number.isFinite(advance) || total < 0 || advance < 0) return false;

  const outstanding = Math.max(0, Math.round((total - advance) * 100) / 100);
  return outstanding < 0.01 || booking.finalPaymentStatus === 'paid';
};
