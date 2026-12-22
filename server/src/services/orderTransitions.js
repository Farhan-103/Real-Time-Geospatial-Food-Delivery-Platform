// Change order states conditionally for customers, restaurant owners and the sweeper.
import { withOrder } from '../jobs/timers.js';
import { cancelAssignment } from './deliveryService.js';
import { Order } from '../models/Order.js';
import { emitToRoom } from '../sockets/realtime.js';
import { HttpError, forbidden } from '../utils/httpError.js';
import { views, missingOrder } from './orderViews.js';
import * as assignmentService from './assignmentService.js';

const steps = {
  accept: ['PLACED', 'ACCEPTED'],
  reject: ['PLACED', 'REJECTED'],
  preparing: ['ACCEPTED', 'PREPARING'],
  ready: ['PREPARING', 'READY'],
  cancel: [{ $in: ['PLACED', 'ACCEPTED'] }, 'CANCELLED'],
  expire: ['PLACED', 'CANCELLED'],
};
// Send a single status notification to the union of all authorized rooms.
function publish(order, at) {
  const rooms = [
    'order:' + order.id,
    'user:' + order.customer,
    'restaurant:' + order.restaurant,
  ];
  emitToRoom(rooms, 'order:status', { orderId: order.id, status: order.status, at });
}
// Match both ownership and the previous state in the same write that appends history.
async function change(filter, action, by, reason) {
  const [previous, status] = steps[action];
  const at = new Date();
  const fields = { status };
  if (reason) fields.cancelReason = reason;
  const cancelling = status === 'CANCELLED';
  if (cancelling) fields.assignment = { state: 'IDLE', round: 0, declinedAgents: [] };
  const order = await Order.findOneAndUpdate(
    { ...filter, status: previous },
    { $set: fields, $push: { statusHistory: { status, at, by } } },
    { new: !cancelling, runValidators: true },
  );
  // Cancellation returns the old document so cleanup knows exactly which reservation to release.
  if (order && cancelling) {
    const saved = await Order.findById(order.id);
    publish(saved, at);
    await cancelAssignment(order);
    return saved;
  }
  if (order) publish(order, at);
  return order;
}
// Apply one authorized API action or distinguish absence, wrong owner and stale state.
async function applyAction(id, action, user, shop, reason, env) {
  const scope = action === 'cancel' ? { customer: user.id } : { restaurant: shop.id };
  let order = await change({ _id: id, ...scope }, action, user.role, reason);
  if (!order) {
    const current = await Order.findById(id).select('customer restaurant');
    if (!current) throw missingOrder();
    if (
      action === 'cancel'
        ? String(current.customer) !== user.id
        : String(current.restaurant) !== shop.id
    )
      throw forbidden();
    throw new HttpError(
      409,
      'INVALID_TRANSITION',
      'Order cannot change from its current status',
    );
  }
  if (action === 'accept') order = await assignmentService.start(id, env);
  return (await views([order], user.role))[0];
}
// Serialize order changes with assignment decisions and timer callbacks.
export function transition(id, action, user, shop, reason, env) {
  return withOrder(id, applyAction.bind(null, id, action, user, shop, reason, env));
}
// Check the cutoff inside the same queue used by manual acceptance.
export function expireOrder(id, cutoff) {
  return withOrder(
    id,
    change.bind(
      null,
      { _id: id, createdAt: { $lte: cutoff } },
      'expire',
      'system',
      'RESTAURANT_NO_RESPONSE',
    ),
  );
}
