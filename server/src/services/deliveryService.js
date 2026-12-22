// Handle shared-console actions with conditional order and agent updates.
import { Order, Restaurant, DeliveryAgent } from '../models/index.js';
import { HttpError } from '../utils/httpError.js';
import { emitToRoom, endTracking } from '../sockets/realtime.js';
import { clearTimer, withOrder } from '../jobs/timers.js';
import { offerFilter, offerExpired, declineOffer, search } from './assignmentService.js';
import { releaseAgent, expired } from './assignmentEvents.js';
import { publishAgentStatus } from './agentService.js';
import { logAssignment } from './assignmentLog.js';
import { taskView } from './deliveryViews.js';

// Only the first matching console action can assign the order.
async function acceptOffer(id, agentId, deadline, env) {
  const order = await Order.findOneAndUpdate(
    offerFilter(id, agentId, deadline),
    {
      $set: {
        'assignment.state': 'ASSIGNED',
        'assignment.assignedAgent': agentId,
        'assignment.pendingAgent': null,
        'assignment.offerExpiresAt': null,
      },
    },
    { new: true },
  );
  if (!order) throw offerExpired();
  clearTimer(id);
  const agent = await DeliveryAgent.findOneAndUpdate(
    { _id: agentId, status: 'OFFERED', currentOrder: id },
    { $set: { status: 'BUSY' } },
    { new: true },
  );
  if (!agent) {
    // If the reservation disappeared, return the order to search without taking another order's agent.
    const retry = await Order.findOneAndUpdate(
      { _id: id, 'assignment.state': 'ASSIGNED', 'assignment.assignedAgent': agentId },
      { $set: { 'assignment.state': 'SEARCHING', 'assignment.assignedAgent': null } },
      { new: true },
    );
    expired(order, agentId, 'TIMEOUT');
    if (retry) await search(retry, env);
    throw offerExpired();
  }
  const restaurant = await Restaurant.findById(order.restaurant);
  await logAssignment({ order, agent, restaurant, type: 'ACCEPTED' });
  expired(order, agentId, 'TAKEN');
  publishAgentStatus(agent);
  emitToRoom(['order:' + id, 'user:' + order.customer], 'order:partner-assigned', {
    orderId: id,
    agent: { id: agent.id, code: agent.code },
  });
  return { task: taskView(order, agent, restaurant) };
}

// Capture the offer before queueing so simultaneous actions refer to the same agent.
export async function respond(id, accept, input, env) {
  const order = await Order.findOne({ _id: id, 'assignment.state': 'OFFERED' }).select(
    'assignment',
  );
  if (!order) throw offerExpired();
  const { pendingAgent, offerExpiresAt } = order.assignment;
  if (!pendingAgent || !offerExpiresAt) throw offerExpired();
  const agentId = String(pendingAgent);
  if (input.agentId && input.agentId !== agentId) throw offerExpired();
  if (input.expiresAt && Date.parse(input.expiresAt) !== offerExpiresAt.getTime())
    throw offerExpired();
  // Revalidate the deadline when this action actually reaches the front of the queue.
  async function act() {
    if (accept) return acceptOffer(id, agentId, offerExpiresAt, env);
    await declineOffer(id, agentId, offerExpiresAt, 'DECLINED', env);
    return { ok: true };
  }
  return withOrder(id, act);
}

// Free only the agent linked to a cancelled order and close outstanding console cards.
export async function cancelAssignment(previous) {
  clearTimer(previous.id);
  const { pendingAgent, assignedAgent } = previous.assignment;
  const agent = await releaseAgent(
    pendingAgent ?? assignedAgent,
    previous.id,
    pendingAgent ? 'OFFERED' : 'BUSY',
  );
  if (pendingAgent) expired(previous, pendingAgent, 'CANCELLED');
  if (assignedAgent) emitToRoom('delivery', 'task:removed', { orderId: previous.id });
  endTracking(previous.id);
  const restaurant = await Restaurant.findById(previous.restaurant);
  await logAssignment({ order: previous, agent, restaurant, type: 'CANCELLED' });
}

// Validate the active task and atomically advance pickup or completion.
export function finishStep(id, deliver) {
  // A duplicate action must fail even if both tabs read the same initial status.
  async function advance() {
    const status = deliver ? 'DELIVERED' : 'PICKED_UP';
    const expected = deliver ? 'PICKED_UP' : 'READY';
    const at = new Date();
    const agent = await DeliveryAgent.findOne({ currentOrder: id, status: 'BUSY' });
    if (!agent) throw new HttpError(409, 'INVALID_TRANSITION', 'No active delivery');
    const order = await Order.findOneAndUpdate(
      {
        _id: id,
        status: expected,
        'assignment.state': 'ASSIGNED',
        'assignment.assignedAgent': agent.id,
      },
      { $set: { status }, $push: { statusHistory: { status, at, by: 'delivery' } } },
      { new: true },
    );
    if (!order) throw new HttpError(409, 'INVALID_TRANSITION', 'Order cannot advance');
    if (deliver) {
      clearTimer(id);
      const released = await releaseAgent(agent.id, id, 'BUSY');
      const restaurant = await Restaurant.findById(order.restaurant);
      await logAssignment({ order, restaurant, agent: released ?? agent, type: 'DELIVERED' });
    }
    emitToRoom(
      ['order:' + id, 'user:' + order.customer, 'restaurant:' + order.restaurant],
      'order:status',
      { orderId: id, status, at },
    );
    if (deliver) endTracking(id);
    return { status };
  }
  return withOrder(id, advance);
}
