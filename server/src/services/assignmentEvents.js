// Publish assignment changes only to the rooms entitled to receive them.
import { emitToRoom } from '../sockets/realtime.js';
import { DeliveryAgent } from '../models/DeliveryAgent.js';
import { publishAgentStatus } from './agentService.js';

// Send search progress to the order, customer and admin without private address data.
export function progress(order) {
  emitToRoom(
    ['order:' + order.id, 'user:' + order.customer, 'admin'],
    'order:assignment-state',
    { orderId: order.id, state: order.assignment.state },
  );
}
// Remove the old card from all open delivery consoles.
export function expired(order, agentId, reason) {
  emitToRoom('delivery', 'offer:expired', {
    orderId: order.id,
    agentId: String(agentId),
    reason,
  });
}
// Release only an agent that still points to this order, never a newer assignment.
export async function releaseAgent(id, orderId, status) {
  if (!id) return null;
  const agent = await DeliveryAgent.findOneAndUpdate(
    { _id: id, status, currentOrder: orderId },
    { $set: { status: 'FREE', currentOrder: null } },
    { new: true },
  );
  if (agent) publishAgentStatus(agent);
  return agent;
}
