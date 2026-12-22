// Build safe order responses for REST and the restaurant's new-order event.
import { deliveryText } from './deliveryViews.js';
import { Order, Review, Restaurant } from '../models/index.js';
import { fromPoint } from '../utils/geo.js';
import { forbidden, HttpError } from '../utils/httpError.js';

// Return the shared missing-order error for detail and action requests.
export function missingOrder() {
  return new HttpError(404, 'NOT_FOUND', 'Order not found');
}
// Return a snapshot item without internal MongoDB fields.
function itemView({ menuItem, name, price, qty }) {
  return { menuItemId: String(menuItem), name, price, qty };
}
// Start with fields shared by all roles, then explicitly add private fields.
export function orderView(order, role, myRating) {
  const {
    id,
    status,
    items,
    totalAmount,
    restaurant,
    customer,
    assignment,
    statusHistory,
    cancelReason,
    createdAt,
  } = order;
  const agent = assignment.assignedAgent;
  const result = {
    id,
    shortId: id.slice(-6).toUpperCase(),
    status,
    items: items.map(itemView),
    totalAmount,
    restaurant: { id: restaurant.id, name: restaurant.name },
    assignment: {
      state: assignment.state,
      assignedAgent: agent ? { id: agent.id, code: agent.code } : null,
      offerExpiresAt: assignment.offerExpiresAt ?? undefined,
    },
    statusHistory,
    cancelReason,
    createdAt,
  };
  if (role === 'restaurant' || role === 'admin')
    result.customerName = customer.name.trim().split(/\s+/)[0];
  if (role === 'user' || role === 'admin') {
    result.deliveryLocation = fromPoint(order.deliveryLocation);
    result.restaurant.location = fromPoint(restaurant.location);
  }
  if (role !== 'restaurant') {
    // The reverse lookup fallback embeds coordinates, which delivery must never receive.
    result.addressText =
      role === 'delivery' ? deliveryText(order.addressText) : order.addressText;
    result.addressNote = order.addressNote;
  }
  if (role === 'user') result.myRating = myRating ?? null;
  return result;
}
// Populate all selected records in batches, including the customer's own ratings.
export async function views(rows, role) {
  if (!rows.length) return [];
  await Order.populate(rows, [
    { path: 'restaurant', select: 'name location' },
    { path: 'assignment.assignedAgent', select: 'code' },
  ]);
  if (['admin', 'restaurant'].includes(role))
    await Order.populate(rows, { path: 'customer', select: 'name' });
  const ratings = new Map();
  if (role === 'user') {
    const ids = [];
    for (const row of rows) if (row.status === 'DELIVERED') ids.push(row._id);
    if (ids.length) {
      const reviews = await Review.find({ order: { $in: ids }, isDemo: false }).select(
        'order rating',
      );
      for (const review of reviews) ratings.set(String(review.order), review.rating);
    }
  }
  const data = [];
  for (const row of rows) data.push(orderView(row, role, ratings.get(row.id)));
  return data;
}
// Check ownership or an active delivery task before populating private order details.
export async function getOrder(id, user) {
  const order = await Order.findById(id);
  if (!order) throw missingOrder();
  if (!(await canReadOrder(order, user))) throw forbidden();
  return (await views([order], user.role))[0];
}
// Use one permission rule for both HTTP details and Socket.io tracking.
export async function canReadOrder(order, user) {
  if (user.role === 'admin') return true;
  if (user.role === 'user') return String(order.customer) === user.id;
  if (user.role === 'restaurant')
    return Boolean(await Restaurant.exists({ _id: order.restaurant, owner: user.id }));
  return (
    user.role === 'delivery' &&
    order.assignment.state === 'ASSIGNED' &&
    Boolean(order.assignment.assignedAgent) &&
    ['ACCEPTED', 'PREPARING', 'READY', 'PICKED_UP'].includes(order.status)
  );
}
// Limit lists by the authenticated identity before counting and paginating.
export async function listOrders(user, shop, { page, limit, status }) {
  const filter = {};
  if (user.role === 'user') filter.customer = user.id;
  else if (user.role === 'restaurant') filter.restaurant = shop.id;
  else if (user.role !== 'admin') throw forbidden();
  if (status) filter.status = status;
  const [rows, total] = await Promise.all([
    Order.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Order.countDocuments(filter),
  ]);
  return { data: await views(rows, user.role), meta: { page, limit, total } };
}
