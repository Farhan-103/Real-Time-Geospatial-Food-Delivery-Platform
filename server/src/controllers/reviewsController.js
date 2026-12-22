// Handle rating submissions, read-only review lists and admin demo actions.
import { rateOrder, listReviews } from '../services/reviewService.js';
import { visibleRestaurant } from '../services/restaurantService.js';
import { seedDemo, clearDemo } from '../services/demoReviews.js';

// Return the newly recorded review and updated restaurant average.
export async function rate(req, res) {
  res.status(201).json({ data: await rateOrder(req.user, req.params.id, req.input) });
}
// Select the owner's restaurant or check visibility on a customer request.
export async function list(req, res) {
  const shop = req.shop ?? (await visibleRestaurant(req.params.id));
  res.json(await listReviews(shop.id, req.input));
}
// Return the number of demo reviews created by this admin.
export async function seed(req, res) {
  res.json({ data: await seedDemo() });
}
// Remove demo reviews and return the deletion count.
export async function clear(req, res) {
  res.json({ data: await clearDemo() });
}
