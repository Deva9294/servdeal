export const getBookingPaymentFailurePatch = (paymentStage) => {
  if (paymentStage === 'advance') {
    return { paymentStatus: 'failed', advancePaymentStatus: 'failed' };
  }
  if (paymentStage === 'final') {
    return { finalPaymentStatus: 'failed' };
  }
  return null;
};

export const canTransitionPayuPayment = (currentStatus, nextStatus) => {
  const retryableStatuses = ['created', 'failed'];
  if (nextStatus === 'paid' || nextStatus === 'failed') {
    return retryableStatuses.includes(currentStatus);
  }
  return false;
};
