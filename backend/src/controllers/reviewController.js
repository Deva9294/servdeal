import Review from '../models/Review.js';
import Booking from '../models/Booking.js';
import { AppError } from '../utils/AppError.js';
import Provider from '../models/Provider.js';
import { catchAsync } from '../utils/catchAsync.js';

export const createReview = catchAsync(async (req, res) => {
  const { booking: bookingId, rating, comment, photos = [] } = req.body;
  if (!bookingId) throw new AppError('Booking is required for a review.', 400);
  const booking = await Booking.findById(bookingId);
  if (!booking) throw new AppError('Booking not found.', 404);
  if (String(booking.customer) !== String(req.user._id)) throw new AppError('You can review only your own booking.', 403);
  if (booking.status !== 'completed') throw new AppError('Review is available after service completion.', 400);
  if (!booking.provider) throw new AppError('Provider is not assigned to this booking.', 400);
  if (await Review.findOne({ booking: booking._id })) throw new AppError('This booking has already been reviewed.', 409);
  const cleanPhotos = Array.isArray(photos) ? photos.filter((url) => typeof url === 'string' && /^https:\/\//i.test(url)).slice(0, 5) : [];
  const review = await Review.create({ booking: booking._id, provider: booking.provider, service: booking.service, rating, comment, photos: cleanPhotos, customer: req.user._id, isVerifiedBooking: true });
  const provider = await Provider.findById(req.body.provider);
  if (provider) {
    const reviews = await Review.find({ provider: provider._id, isVisible: true });
    provider.reviewCount = reviews.length;
    provider.rating =
      reviews.reduce((s, r) => s + r.rating, 0) / reviews.length || provider.rating;
    await provider.save();
  }
  booking.customerRating = rating;
  booking.customerReview = comment || '';
  await booking.save();
  res.status(201).json({ success: true, data: review });
});

export const getReviews = catchAsync(async (req, res) => {
  const filter = {};
  if (req.query.provider) filter.provider = req.query.provider;
  if (req.query.service) filter.service = req.query.service;
  const reviews = await Review.find(filter)
    .populate('customer', 'name avatar')
    .sort('-createdAt');
  res.json({ success: true, data: reviews });
});
