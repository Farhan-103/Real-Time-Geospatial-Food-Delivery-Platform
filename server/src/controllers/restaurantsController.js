// Handle customer reads and administrative restaurant actions.
import { resolveCenter, search } from '../services/searchService.js';
import { recommended } from '../services/recommendationService.js';
import {
  detail,
  visibleRestaurant,
  listRestaurants,
  setSuspension,
} from '../services/restaurantService.js';
import { listMenu } from '../services/menuService.js';
// Return customer fields only for an active and open restaurant.
export async function restaurant(req, res) {
  res.json({ data: detail(await visibleRestaurant(req.input.id)) });
}
// Check visibility before listing available dishes.
export async function menu(req, res) {
  const shop = await visibleRestaurant(req.input.id);
  res.json({ data: await listMenu(shop.id, true) });
}
// Return the admin list with pagination metadata.
export async function list(req, res) {
  res.json(await listRestaurants(req.input));
}
// Hide the selected restaurant and return its new status.
export async function suspend(req, res) {
  res.json({ data: detail(await setSuspension(req.input.id, true), true) });
}
// Recalculate the restaurant status after suspension.
export async function unsuspend(req, res) {
  res.json({ data: detail(await setSuspension(req.input.id, false), true) });
}
// Find a page of nearby restaurants for the authenticated customer.
export async function nearby(req, res) {
  const center = resolveCenter(req.input, req.user);
  res.json(await search(center, req.input, req.app.locals.env));
}
// Return the ranked restaurants around the requested or saved center.
export async function recommendations(req, res) {
  const center = resolveCenter(req.input, req.user);
  res.json({ data: await recommended(center, req.app.locals.env) });
}
