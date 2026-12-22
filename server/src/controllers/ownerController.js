// Supply the authenticated owner's restaurant to all profile and menu actions.
import { Restaurant } from '../models/Restaurant.js';
import { forbidden } from '../utils/httpError.js';
import { detail, editProfile, goLive, setOpen } from '../services/restaurantService.js';
import * as menu from '../services/menuService.js';

// Resolve ownership from the current database user, never from the request body.
export async function ownRestaurant(req, res, next) {
  req.shop = await Restaurant.findOne({ owner: req.user.id });
  if (!req.shop) throw forbidden();
  next();
}
// Return the owner's current profile with the imported cuisine hint.
export function profile(req, res) {
  res.json({ data: detail(req.shop, true) });
}
// Save validated profile fields and return the updated profile.
export async function edit(req, res) {
  res.json({ data: detail(await editProfile(req.shop, req.input), true) });
}
// Check the Go Live requirements and return the active restaurant.
export async function activate(req, res) {
  res.json({ data: detail(await goLive(req.shop), true) });
}
// Change the open switch for the current restaurant.
export async function toggle(req, res) {
  res.json({ data: detail(await setOpen(req.shop, req.input.isOpen), true) });
}
// Include unavailable items in the owner menu.
export async function list(req, res) {
  res.json({ data: await menu.listMenu(req.shop.id) });
}
// Create one item for the current restaurant.
export async function add(req, res) {
  res.status(201).json({ data: await menu.addItem(req.shop.id, req.input) });
}
// Apply a checked patch to the item identified in the route.
export async function update(req, res) {
  res.json({ data: await menu.editItem(req.shop.id, req.params.itemId, req.input) });
}
// Delete an owned item and return an empty success response.
export async function remove(req, res) {
  await menu.removeItem(req.shop.id, req.input.itemId);
  res.sendStatus(204);
}
// Add one demo template and return the created items.
export async function sample(req, res) {
  res.json({ data: await menu.sampleMenu(req.shop, req.input.template) });
}
