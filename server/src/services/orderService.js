// Validate a cart against live database values and save one immutable order snapshot.
import { MenuItem, Order, Restaurant } from '../models/index.js';
import { boxFromCenter, fromPoint, isPointInBox, toPoint } from '../utils/geo.js';
import { HttpError } from '../utils/httpError.js';
import { emitToRoom } from '../sockets/realtime.js';
import { ensureAgents } from './agentService.js';
import { orderView } from './orderViews.js';

// Load the open restaurant and check its position against the saved delivery square.
async function restaurantFor(id, center, env) {
  const shop = await Restaurant.findOne({ _id: id, status: 'ACTIVE', isOpen: true });
  if (!shop) throw new HttpError(409, 'RESTAURANT_NOT_AVAILABLE', 'Restaurant is unavailable');
  const box = boxFromCenter(center.lat, center.lng, env.MAP_SIDE_KM);
  const point = fromPoint(shop.location);
  if (!isPointInBox(point.lat, point.lng, box))
    throw new HttpError(
      400,
      'RESTAURANT_OUT_OF_RANGE',
      'Restaurant is outside the delivery area',
    );
  return { shop, box };
}
// Reject the entire cart if even one selected item cannot be ordered.
function invalidCart() {
  return new HttpError(400, 'VALIDATION_ERROR', 'Check item availability and quantities', [
    'items',
  ]);
}
// Snapshot each dish once and use integer cents to avoid floating point addition errors.
async function snapshot(restaurant, lines) {
  let units = 0;
  const ids = new Set();
  for (const line of lines) {
    units += line.qty;
    ids.add(line.menuItemId);
  }
  if (units > 30 || ids.size !== lines.length) throw invalidCart();
  const rows = await MenuItem.find({ restaurant, isAvailable: true, _id: { $in: [...ids] } });
  if (rows.length !== lines.length) throw invalidCart();
  const byId = new Map();
  for (const row of rows) byId.set(row.id, row);
  let cents = 0;
  const items = [];
  for (const { menuItemId, qty } of lines) {
    const { name, price } = byId.get(menuItemId);
    cents += Math.round(price * 100) * qty;
    if (!Number.isSafeInteger(cents)) throw invalidCart();
    items.push({ menuItem: menuItemId, name, price, qty });
  }
  return { items, totalAmount: cents / 100 };
}
// Create the order for the authenticated customer and send only the owner view.
export async function placeOrder(user, input, env) {
  const address = user.deliveryAddress;
  if (!address?.location)
    throw new HttpError(400, 'ADDRESS_REQUIRED', 'Save a delivery address first');
  const center = fromPoint(address.location);
  const { shop, box } = await restaurantFor(input.restaurantId, center, env);
  const cart = await snapshot(shop.id, input.items);
  // Fill the delivery area only for a valid cart, before committing the order.
  await ensureAgents(box, env);
  const order = await Order.create({
    ...cart,
    customer: user.id,
    restaurant: shop.id,
    deliveryLocation: toPoint(center.lat, center.lng),
    addressText: address.text,
    addressNote: input.addressNote ?? address.note ?? '',
    status: 'PLACED',
    assignment: { state: 'IDLE' },
    statusHistory: [{ status: 'PLACED', at: new Date(), by: 'user' }],
  });
  // Reuse the records already checked instead of loading the address a second time.
  order.customer = user;
  order.restaurant = shop;
  emitToRoom('restaurant:' + shop.id, 'order:new', { order: orderView(order, 'restaurant') });
  return orderView(order, 'user');
}
