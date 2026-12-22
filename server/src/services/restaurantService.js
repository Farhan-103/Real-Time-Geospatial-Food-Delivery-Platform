// Apply restaurant profile, visibility and admin rules before publishing updates.
import { Restaurant, MenuItem } from '../models/index.js';
import { HttpError, forbidden } from '../utils/httpError.js';
import { fromPoint } from '../utils/geo.js';
import { emitToRoom } from '../sockets/realtime.js';

// Expose status and the imported cuisine hint only to owners and admins.
export function detail(shop, staff = false) {
  const {
    id,
    name,
    cuisines,
    rating,
    ratingCount,
    priceForTwo,
    avgDeliveryTime,
    isOpen,
    description = '',
    location,
    status,
    osmCuisine,
  } = shop;
  const data = {
    id,
    name,
    cuisines,
    rating,
    ratingCount,
    priceForTwo,
    avgDeliveryTime,
    isOpen,
    description,
    location: fromPoint(location),
  };
  if (staff) Object.assign(data, { status, osmCuisine });
  return data;
}
// Return a consistent error for deleted or hidden restaurants.
function notFound() {
  return new HttpError(404, 'NOT_FOUND', 'Restaurant not found');
}
// Require a visible restaurant for both customer detail and menu requests.
export async function visibleRestaurant(id) {
  const shop = await Restaurant.findOne({ _id: id, status: 'ACTIVE', isOpen: true });
  if (!shop) throw notFound();
  return shop;
}
// List restaurants for an administrator with literal name matching and pagination.
export async function listRestaurants({ status, q, page, limit }) {
  const filter = {};
  if (status) filter.status = status;
  if (q) filter.name = new RegExp(q.replace(/[.*+?^$\x7b\x7d()|[\]\\]/g, '\\$&'), 'i');
  const [shops, total] = await Promise.all([
    Restaurant.find(filter)
      .sort({ name: 1, _id: 1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Restaurant.countDocuments(filter),
  ]);
  const data = [];
  for (const shop of shops) data.push(detail(shop, true));
  return { data, meta: { page, limit, total } };
}
// Return one field name for each missing part of a complete profile.
async function checklist(shop) {
  const missing = [];
  if (!shop.cuisines.length) missing.push('cuisines');
  if (!(shop.priceForTwo > 0)) missing.push('priceForTwo');
  if (!(shop.avgDeliveryTime > 0)) missing.push('avgDeliveryTime');
  if (!(await MenuItem.exists({ restaurant: shop.id, isAvailable: true })))
    missing.push('availableMenuItem');
  return missing;
}
// Send only the map fields after the database confirms a visibility action.
function publish(shop) {
  const { id, name, location, cuisines, rating, status, isOpen } = detail(shop, true);
  for (const room of ['map', 'admin']) {
    if (status === 'ACTIVE' && isOpen)
      emitToRoom(room, 'restaurant:live', {
        restaurant: { id, name, location, cuisines, rating, status },
      });
    else emitToRoom(room, 'restaurant:hidden', { restaurantId: id });
  }
}
// Update only the four fields accepted by the profile validator.
export async function editProfile(shop, input) {
  const saved = await Restaurant.findOneAndUpdate(
    { _id: shop.id, owner: shop.owner },
    { $set: input },
    { new: true, runValidators: true },
  );
  if (!saved) throw forbidden();
  if (saved.status === 'ACTIVE' && saved.isOpen) publish(saved);
  return saved;
}
// Prevent stale owner actions from reversing a simultaneous suspension.
async function transition(shop, changes) {
  const saved = await Restaurant.findOneAndUpdate(
    { _id: shop.id, owner: shop.owner, status: shop.status, updatedAt: shop.updatedAt },
    { $set: changes },
    { new: true, runValidators: true },
  );
  if (!saved)
    throw new HttpError(
      409,
      'INVALID_TRANSITION',
      'Restaurant changed. Reload and try again.',
    );
  publish(saved);
  return saved;
}
// Open only an approved or active restaurant with a complete menu and profile.
export async function goLive(shop) {
  const missing = await checklist(shop);
  if (!['APPROVED', 'ACTIVE'].includes(shop.status)) missing.unshift('status');
  if (missing.length)
    throw new HttpError(400, 'PROFILE_INCOMPLETE', 'Complete the Go Live checklist', missing);
  const changes = { status: 'ACTIVE', isOpen: true };
  if (shop.status !== 'ACTIVE') changes.activatedAt = new Date();
  return transition(shop, changes);
}
// Allow only an active restaurant to toggle accepting orders.
export async function setOpen(shop, isOpen) {
  if (shop.status !== 'ACTIVE')
    throw new HttpError(409, 'INVALID_TRANSITION', 'Restaurant must be active');
  return transition(shop, { isOpen });
}
// Remember the open switch while suspended and recheck completeness on return.
export async function setSuspension(id, suspend) {
  const shop = await Restaurant.findById(id);
  if (!shop) throw notFound();
  if ((shop.status === 'SUSPENDED') === suspend)
    throw new HttpError(409, 'INVALID_TRANSITION', 'Invalid suspension change');
  if (suspend)
    return transition(shop, { status: 'SUSPENDED', wasOpen: shop.isOpen, isOpen: false });
  const active = shop.owner != null && (await checklist(shop)).length === 0;
  const changes = {
    status: active ? 'ACTIVE' : 'APPROVED',
    isOpen: active && shop.wasOpen,
    wasOpen: false,
  };
  if (active) changes.activatedAt = new Date();
  return transition(shop, changes);
}
