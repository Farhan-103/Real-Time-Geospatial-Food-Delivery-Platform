// Save assignment history for nearby map snapshots and real-time notifications.
import { AssignmentEvent } from '../models/AssignmentEvent.js';
import { boxPolygon } from '../utils/geo.js';
import { emitToRoom } from '../sockets/realtime.js';

// Keep the restaurant point in MongoDB for filtering and omit it from the public log.
function eventView({
  id,
  type,
  order,
  orderShortId,
  agentCode,
  restaurantName,
  distanceMeters,
  at,
}) {
  return {
    id,
    type,
    orderId: String(order),
    orderShortId,
    agentCode: agentCode ?? null,
    restaurantName,
    distanceMeters,
    at,
  };
}
// Record an event from trusted order, restaurant and optional agent records.
export async function logAssignment({ order, restaurant, agent, type, distanceMeters }) {
  const saved = await AssignmentEvent.create({
    order: order.id,
    orderShortId: order.id.slice(-6).toUpperCase(),
    agent: agent?.id,
    agentCode: agent?.code,
    restaurantName: restaurant.name,
    restaurantLocation: restaurant.location,
    type,
    distanceMeters,
  });
  const event = eventView(saved);
  emitToRoom(['map', 'admin'], 'assignment:log', { event });
  return event;
}
// Filter by restaurant position before selecting the twenty newest events.
export async function recentLog(box) {
  const rows = await AssignmentEvent.find({
    restaurantLocation: { $geoWithin: { $geometry: boxPolygon(box) } },
  })
    .sort({ at: -1, _id: -1 })
    .limit(20);
  return rows.map(eventView);
}
