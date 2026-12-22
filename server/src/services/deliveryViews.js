// Build the shared delivery console payloads without sending customer coordinates.
import { fromPoint, haversineMeters } from '../utils/geo.js';
import { Order } from '../models/Order.js';
export const waiting = ['ACCEPTED', 'PREPARING', 'READY'];
export const active = [...waiting, 'PICKED_UP'];

// Include the same order and agent identifiers on offers and accepted tasks.
function identifiers(order, agent) {
  return {
    orderId: order.id,
    shortId: order.id.slice(-6).toUpperCase(),
    agentId: agent.id,
    agentCode: agent.code,
  };
}
// Measure restaurant distance and expose only non-address details before acceptance.
export function offerView(order, agent, restaurant) {
  let itemsCount = 0;
  for (const line of order.items) itemsCount += line.qty;
  return {
    ...identifiers(order, agent),
    restaurant: { id: restaurant.id, name: restaurant.name },
    distanceMeters: Math.round(
      haversineMeters(fromPoint(restaurant.location), fromPoint(agent.location)),
    ),
    itemsCount,
    totalAmount: order.totalAmount,
    expiresAt: order.assignment.offerExpiresAt,
  };
}
// Remove the generated location fallback because it embeds private coordinates.
export function deliveryText(text) {
  return text?.startsWith('Live location (') ? 'Live location' : (text ?? '');
}
// Only accepted assignments may expose address text and a delivery note.
export function taskView(order, agent, restaurant) {
  return {
    ...identifiers(order, agent),
    restaurantName: restaurant.name,
    status: order.status,
    addressText: deliveryText(order.addressText),
    addressNote: order.addressNote ?? '',
  };
}
// Load all current offers and active tasks for the shared delivery account.
export async function tasks() {
  const rows = await Order.find({
    $or: [
      {
        status: { $in: waiting },
        'assignment.state': 'OFFERED',
        'assignment.offerExpiresAt': { $gt: new Date() },
      },
      { status: { $in: active }, 'assignment.state': 'ASSIGNED' },
    ],
  })
    .sort({ createdAt: 1 })
    .populate('restaurant', 'name location')
    .populate(
      'assignment.pendingAgent assignment.assignedAgent',
      'code status currentOrder location',
    );
  const result = { offers: [], active: [] };
  for (const row of rows) {
    const { state, pendingAgent, assignedAgent, offerExpiresAt } = row.assignment;
    const agent = state === 'OFFERED' ? pendingAgent : assignedAgent;
    if (!agent || String(agent.currentOrder) !== row.id || !row.restaurant) continue;
    if (state === 'OFFERED' && agent.status === 'OFFERED' && offerExpiresAt > Date.now())
      result.offers.push(offerView(row, agent, row.restaurant));
    if (state === 'ASSIGNED' && agent.status === 'BUSY')
      result.active.push(taskView(row, agent, row.restaurant));
  }
  return result;
}
