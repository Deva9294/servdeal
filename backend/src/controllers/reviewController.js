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
  const provider = await Provider.findById(booking.provider);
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
  const filter = { isVisible: { $ne: false } };
  if (req.query.provider) filter.provider = req.query.provider;
  if (req.query.service) filter.service = req.query.service;
  const reviews = await Review.find(filter)
    .populate('customer', 'name avatar')
    .sort('-createdAt');
  res.json({ success: true, data: reviews });
});


export const reportReview = catchAsync(async (req, res) => {
  const { reason, details = '' } = req.body;
  const allowed = ['spam', 'abuse', 'fake', 'privacy', 'irrelevant', 'other'];
  if (!allowed.includes(reason)) throw new AppError('Choose a valid report reason.', 400);
  const review = await Review.findById(req.params.id).select('customer');
  if (!review) throw new AppError('Review not found.', 404);
  if (String(review.customer) === String(req.user._id)) throw new AppError('You cannot report your own review.', 400);

  // Enforce one report per user atomically; a read-then-save check can race.
  const updated = await Review.findOneAndUpdate(
    {
      _id: req.params.id,
      isVisible: { $ne: false },
      reports: { $not: { $elemMatch: { user: req.user._id } } },
    },
    {
      $push: { reports: { user: req.user._id, reason, details: String(details).trim().slice(0, 500) } },
      $inc: { reportedCount: 1 },
    },
    { returnDocument: 'after', runValidators: true }
  );
  if (!updated) {
    const stillVisible = await Review.exists({ _id: req.params.id, isVisible: { $ne: false } });
    if (!stillVisible) throw new AppError('Review not found.', 404);
    throw new AppError('You have already reported this review.', 409);
  }
  res.status(201).json({ success: true, message: 'Review report submitted for moderation.' });
});

export const moderateReview = catchAsync(async (req, res) => {
  const { action, note = '' } = req.body;
  if (!['approved', 'hidden'].includes(action)) throw new AppError('Choose approved or hidden moderation action.', 400);
  const review = await Review.findById(req.params.id);
  if (!review) throw new AppError('Review not found.', 404);
  review.isVisible = action === 'approved';
  review.isModerated = true;
  review.moderationResult = { ...review.moderationResult?.toObject?.(), status: action === 'approved' ? 'approved' : 'rejected', reason: String(note).slice(0, 500) };
  review.moderationLog.push({ moderator: req.user._id, action, note: String(note).slice(0, 500) });
  await review.save();

  const visibleReviews = await Review.find({ provider: review.provider, isVisible: { $ne: false } });
  const provider = await Provider.findById(review.provider);
  if (provider) {
    provider.reviewCount = visibleReviews.length;
    provider.rating = visibleReviews.length ? visibleReviews.reduce((sum, item) => sum + item.rating, 0) / visibleReviews.length : 0;
    await provider.save();
  }
  res.json({ success: true, data: review });
});
