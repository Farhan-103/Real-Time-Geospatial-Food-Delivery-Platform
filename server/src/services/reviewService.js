// Store one real review per delivered order and keep restaurant totals consistent.
import { Order, Restaurant, Review } from '../models/index.js';
import { HttpError, forbidden } from '../utils/httpError.js';
import { missingOrder } from './orderViews.js';

let maintenance = Promise.resolve();
const writers = new Set();
// Let real reviews run concurrently but never during a demo rebuild.
export function writeReview(task) {
  const work = maintenance.then(task);
  writers.add(work);
  // Release completed work on both success and failure.
  function release() {
    writers.delete(work);
  }
  work.then(release, release);
  return work;
}
// Wait for earlier reviews and demo jobs, then hold new reviews until this job finishes.
export function demoJob(task) {
  const work = Promise.allSettled([maintenance, ...writers]).then(task);
  maintenance = work.then(Boolean, Boolean);
  return work;
}

// Use two pipeline stages so division reads the new counts from this same atomic update.
export async function updateRating(id, sum, count, replace = false) {
  const totals = replace
    ? { ratingSum: sum, ratingCount: count }
    : {
        ratingSum: { $add: ['$ratingSum', sum] },
        ratingCount: { $add: ['$ratingCount', count] },
      };
  const restaurant = await Restaurant.findOneAndUpdate(
    { _id: id },
    [
      { $set: totals },
      {
        $set: {
          rating: {
            $cond: [
              { $gt: ['$ratingCount', 0] },
              { $round: [{ $divide: ['$ratingSum', '$ratingCount'] }, 2] },
              0,
            ],
          },
        },
      },
    ],
    { new: true, projection: { rating: 1, ratingCount: 1 } },
  );
  if (!restaurant) throw new HttpError(404, 'NOT_FOUND', 'Restaurant not found');
  return { rating: restaurant.rating, ratingCount: restaurant.ratingCount };
}
// Return a first name for real authors and a guest label for demo entries.
function reviewView({ id, rating, comment = '', user, createdAt }) {
  return {
    id,
    rating,
    comment,
    authorName: user?.name?.trim().split(/\s+/)[0] || 'Guest',
    createdAt,
  };
}
// Provide the same error for a known duplicate or a simultaneous insert.
function duplicate() {
  return new HttpError(409, 'ALREADY_REVIEWED', 'This order has already been reviewed');
}
// Verify ownership and delivery before inserting a rating and updating the totals.
async function saveReview(user, id, { rating, comment }) {
  const order = await Order.findById(id);
  if (!order) throw missingOrder();
  if (String(order.customer) !== user.id) throw forbidden();
  if (order.status !== 'DELIVERED')
    throw new HttpError(409, 'INVALID_TRANSITION', 'Only delivered orders can be reviewed');
  if (order.reviewed || (await Review.exists({ order: id }))) throw duplicate();
  let review;
  try {
    review = await Review.create({
      restaurant: order.restaurant,
      order: id,
      user: user.id,
      rating,
      comment,
      isDemo: false,
    });
  } catch (error) {
    // The partial unique order index decides which parallel submission wins.
    if (error.code === 11000) throw duplicate();
    throw error;
  }
  let restaurant;
  try {
    restaurant = await updateRating(order.restaurant, rating, 1);
  } catch (error) {
    await Review.deleteOne({ _id: review.id });
    throw error;
  }
  await Order.updateOne(
    { _id: id, customer: user.id, status: 'DELIVERED' },
    { $set: { reviewed: true } },
  );
  review.user = user;
  return { review: reviewView(review), restaurant };
}
// Schedule this rating alongside other real reviews and outside demo maintenance.
export function rateOrder(user, id, input) {
  return writeReview(saveReview.bind(null, user, id, input));
}
// Return the newest reviews for one authorized restaurant, with pagination.
export async function listReviews(restaurant, { page, limit }) {
  const filter = { restaurant };
  const [rows, total] = await Promise.all([
    Review.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('user', 'name'),
    Review.countDocuments(filter),
  ]);
  return { data: rows.map(reviewView), meta: { page, limit, total } };
}
