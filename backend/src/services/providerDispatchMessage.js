export const getProviderDispatchCustomerNotification = (booking, dispatched) => {
  const bookingLabel = `${booking.category} booking ${booking.bookingId}`;
  return dispatched
    ? {
        title: 'Service Booked Successfully',
        message: `Your ${bookingLabel} is confirmed. Provider request has been sent.`,
      }
    : {
        title: 'Payment Confirmed - Provider Assignment Pending',
        message: `Your ${bookingLabel} payment is confirmed. We are finalizing the provider request and will update you shortly.`,
      };
};
