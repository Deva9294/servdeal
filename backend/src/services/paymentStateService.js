export const getBookingPaymentFailurePatch = (paymentStage) => {
  if (paymentStage === 'advance') {
    return { paymentStatus: 'failed', advancePaymentStatus: 'failed' };
  }
  if (paymentStage === 'final') {
    return { finalPaymentStatus: 'failed' };
  }
  return null;
};

export const PAYU_RETRYABLE_STATUSES = Object.freeze(['created', 'failed']);

export const canTransitionPayuPayment = (currentStatus, nextStatus) => {
  if (nextStatus === 'paid' || nextStatus === 'failed') {
    return PAYU_RETRYABLE_STATUSES.includes(currentStatus);
  }
  return false;
};
