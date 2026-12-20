import Booking from '../models/Booking.js';
import Payment from '../models/Payment.js';
import { catchAsync } from '../utils/catchAsync.js';
import { AppError } from '../utils/AppError.js';

// Customer history removal is a soft delete: financial and operational records remain intact.
export const hideIncompleteBooking = catchAsync(async (req, res) => {
  const booking = await Booking.findOne({
    _id: req.params.id,
    customer: req.user._id,
  });

  if (!booking) throw new AppError('Booking not found', 404);
  if (booking.customerHiddenAt) {
    return res.json({ success: true, message: 'Booking already removed from your history.' });
  }

  const removableStatuses = ['pending', 'cancelled'];
  if (!removableStatuses.includes(booking.status)) {
    throw new AppError('Only failed or incomplete bookings can be removed from history.', 409);
  }

  if (
    booking.paymentStatus === 'paid' ||
    booking.advancePaymentStatus === 'paid' ||
    booking.finalPaymentStatus === 'paid'
  ) {
    throw new AppError('This booking has a successful payment and cannot be removed.', 409);
  }

  // A created PayU order may still complete. Wait until the gateway marks it failed.
  const paymentRecords = await Payment.find({ booking: booking._id }).select('status').lean();
  if (paymentRecords.some((payment) => payment.status === 'created' || payment.status === 'paid')) {
    throw new AppError('Payment is still processing or has succeeded. Check payment status before deleting.', 409);
  }

  booking.customerHiddenAt = new Date();
  booking.customerHiddenReason = 'customer_removed_incomplete_booking';
  booking.timeline.push({
    status: 'hidden',
    note: 'Customer removed failed/incomplete booking from their history; audit and payment records retained.',
  });
  await booking.save();

  res.json({ success: true, message: 'Incomplete booking removed from your history.' });
});
