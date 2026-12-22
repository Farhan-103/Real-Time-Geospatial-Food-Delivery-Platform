// Manage public claims and provide limited views for customers and admins.
import { ClaimRequest, Restaurant, User } from '../models/index.js';
import { emitToRoom } from '../sockets/realtime.js';
import { HttpError } from '../utils/httpError.js';

// Return the same conflict for a missing or unavailable claim target.
export function unavailable() {
  return new HttpError(
    409,
    'RESTAURANT_NOT_CLAIMABLE',
    'Restaurant is not available for a claim',
  );
}
// Report a duplicate user email during submission or approval.
export function emailConflict() {
  return new HttpError(409, 'EMAIL_IN_USE', 'Email already in use');
}
// Search literal name fragments and return only identifiers and names.
export async function available(q) {
  const filter = { status: 'UNCLAIMED', owner: null };
  // Escape metacharacters so the search text is always literal.
  if (q) filter.name = new RegExp(q.replace(/[.*+?^$\x7b\x7d()|[\]\\]/g, '\\$&'), 'i');
  const rows = await Restaurant.find(filter)
    .select('name')
    .sort({ name: 1, _id: 1 })
    .limit(50);
  const results = [];
  for (const { id, name } of rows) results.push({ id, name });
  return results;
}

// Reserve an unclaimed restaurant and notify admins after both writes succeed.
export async function submit({ restaurantId, ownerName, ownerEmail, phone, note }) {
  if (await User.exists({ email: ownerEmail })) throw emailConflict();
  // Only one caller can change the current status from UNCLAIMED.
  const restaurant = await Restaurant.findOneAndUpdate(
    { _id: restaurantId, status: 'UNCLAIMED', owner: null },
    { $set: { status: 'PENDING_CLAIM' } },
  );
  if (!restaurant) throw unavailable();
  let claim;
  try {
    claim = await ClaimRequest.create({
      restaurant: restaurantId,
      ownerName,
      ownerEmail,
      phone,
      note,
    });
  } catch (error) {
    // Keep the reservation if another pending claim already exists.
    if (!(await ClaimRequest.exists({ restaurant: restaurantId, status: 'PENDING' }))) {
      await Restaurant.updateOne(
        { _id: restaurantId, status: 'PENDING_CLAIM', owner: null },
        { $set: { status: 'UNCLAIMED' } },
      );
    }
    if (error.code === 11000) throw unavailable();
    throw error;
  }
  emitToRoom('admin', 'claim:new', { claimId: claim.id, restaurantName: restaurant.name });
  return { claimId: claim.id, status: claim.status };
}

// Shape a populated claim without disclosing account or review internals.
export function claimView(claim, restaurant = claim.restaurant) {
  const { id, ownerName, ownerEmail, phone, note, status, createdAt } = claim;
  return {
    id,
    restaurant: { id: restaurant.id, name: restaurant.name },
    ownerName,
    ownerEmail,
    phone,
    note,
    status,
    createdAt,
  };
}
// Page through recent claims with an optional status filter.
export async function listClaims({ status, page, limit }) {
  const filter = status ? { status } : {};
  const [rows, total] = await Promise.all([
    ClaimRequest.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('restaurant', 'name'),
    ClaimRequest.countDocuments(filter),
  ]);
  const data = [];
  for (const row of rows) data.push(claimView(row));
  return { data, meta: { page, limit, total } };
}
