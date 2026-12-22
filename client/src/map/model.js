// Convert local map snapshots and live messages into pins, lines and readable events.
import { isPointInBox } from '../utils/geo.js';

// Choose a stable icon key when the same agent changes state.
export function pinFor(status) {
  return { FREE: 'free', OFFERED: 'offered', BUSY: 'busy' }[status];
}
// Build human-readable log entries without exposing customer locations.
export function eventText({
  type,
  orderShortId: id,
  agentCode: d,
  restaurantName: name,
  distanceMeters: m,
}) {
  return {
    OFFERED: 'Offer ' + d + ' (' + Math.round(m) + ' m) → ' + name,
    DECLINED: d + ' declined',
    TIMEOUT: d + ' did not answer',
    ACCEPTED: d + ' accepted — assigned (#' + id + ')',
    NO_AGENT: 'No agent available for #' + id,
    CANCELLED: 'Order #' + id + ' cancelled' + (d ? ' — ' + d + ' free' : ''),
    DELIVERED: 'Delivered — ' + d + ' is free',
  }[type];
}
// Remove stale positions and upsert only points in this user's square.
function update(state, field, rows) {
  const entries = new Map();
  for (const item of state[field]) entries.set(item.id, item);
  for (const item of rows) {
    const { lat, lng } = item.location;
    if (isPointInBox(lat, lng, state.box)) entries.set(item.id, item);
    else entries.delete(item.id);
  }
  return { ...state, [field]: [...entries.values()] };
}
// Apply a single status change.
function status(state, { agent }) {
  return update(state, 'agents', [agent]);
}
// Move free agents or insert newly spawned ones.
function refreshed(state, { agents }) {
  return update(state, 'agents', agents);
}
// Drop agents cleared by the admin.
function removed(state, { ids }) {
  const agents = [];
  for (const a of state.agents) if (!ids.includes(a.id)) agents.push(a);
  return { ...state, agents };
}
// Add a newly visible restaurant.
function live(state, { restaurant }) {
  return update(state, 'restaurants', [restaurant]);
}
// Remove a closed or suspended restaurant.
function hidden(state, { restaurantId }) {
  const restaurants = [];
  for (const r of state.restaurants) if (r.id !== restaurantId) restaurants.push(r);
  return { ...state, restaurants };
}
// Resolve names only if a single visible restaurant matches the public event.
export function matchShop(state, event) {
  let found;
  for (const r of state.restaurants)
    if (r.name === event.restaurantName) {
      if (found) return null;
      found = r;
    }
  return found;
}
// Keep the active order links separate from the 20 rows shown in the panel.
// A newer event for the same order replaces the previous agent after a decline.
function remember(state, event) {
  const links = new Map(state.links);
  if (event.type === 'OFFERED' || event.type === 'ACCEPTED') links.set(event.orderId, event);
  else links.delete(event.orderId);
  return links;
}
// Replay oldest first so the most recent state for each order wins.
export function withLinks(snapshot) {
  const result = { ...snapshot, links: new Map() };
  for (const event of [...snapshot.recentLog].reverse())
    result.links = remember(result, event);
  return result;
}
// Ignore events without a local shop or a known local order.
function log(state, { event }) {
  let local = Boolean(matchShop(state, event) || state.links?.has(event.orderId));
  for (const entry of state.recentLog) {
    if (entry.id === event.id) return state;
    if (entry.orderId === event.orderId) local = true;
  }
  if (!local) return state;
  return {
    ...state,
    links: remember(state, event),
    recentLog: [event, ...state.recentLog].slice(0, 20),
  };
}
// Match an agent by current order, never by proximity.
export function linkedShop(state, agent) {
  if (!agent.orderId || agent.status === 'FREE') return;
  const event = state.links?.get(agent.orderId);
  if (event && event.agentCode === agent.code) return matchShop(state, event);
}
export const mapEvents = {
  'agent:status': status,
  'agents:refreshed': refreshed,
  'agents:removed': removed,
  'restaurant:live': live,
  'restaurant:hidden': hidden,
  'assignment:log': log,
};
