// Admin-only demo review generation and cleanup, isolated from real review submissions.
import { randomInt } from 'node:crypto';
import { Restaurant, Review } from '../models/index.js';
import { demoJob, updateRating } from './reviewService.js';

const stars = [1, 2, 3, 3, 4, 4, 4, 5, 5, 5];
// Create a batch of guest reviews for each active restaurant and apply its sum once.
async function seed() {
  let created = 0;
  for await (const shop of Restaurant.find({ status: 'ACTIVE' }).select('_id').cursor()) {
    const count = randomInt(3, 31);
    const entries = [];
    let sum = 0;
    for (let i = 0; i < count; i++) {
      const rating = stars[randomInt(stars.length)];
      sum += rating;
      entries.push({ restaurant: shop.id, rating, isDemo: true });
    }
    const rows = await Review.insertMany(entries);
    try {
      await updateRating(shop.id, sum, count);
    } catch (error) {
      // Remove only this batch when its restaurant update fails.
      const ids = [];
      for (const row of rows) ids.push(row.id);
      await Review.deleteMany({ _id: { $in: ids }, isDemo: true });
      throw error;
    }
    created += rows.length;
  }
  return { created };
}
// Recalculate every restaurant, including those with no remaining ratings.
async function clear() {
  const { deletedCount } = await Review.deleteMany({ isDemo: true });
  // Group remaining real ratings once rather than querying once per restaurant.
  const totals = await Review.aggregate([
    { $match: { isDemo: false } },
    { $group: { _id: '$restaurant', sum: { $sum: '$rating' }, count: { $sum: 1 } } },
  ]);
  const byShop = new Map();
  for (const row of totals) byShop.set(String(row._id), row);
  for await (const shop of Restaurant.find().select('_id').cursor()) {
    const row = byShop.get(shop.id);
    await updateRating(shop.id, row?.sum ?? 0, row?.count ?? 0, true);
  }
  return { deleted: deletedCount };
}
// Queue a seed request and return its creation count.
export function seedDemo() {
  return demoJob(seed);
}
// Queue a cleanup request and return its deletion count.
export function clearDemo() {
  return demoJob(clear);
}
