export const getProviderDispatchCustomerMessage = (booking, dispatched) => {
  const bookingLabel = `${booking.category} booking ${booking.bookingId}`;
  return dispatched
    ? `Your ${bookingLabel} is confirmed. Provider request has been sent.`
    : `Your ${bookingLabel} payment is confirmed. We are finalizing the provider request and will update you shortly.`;
};
