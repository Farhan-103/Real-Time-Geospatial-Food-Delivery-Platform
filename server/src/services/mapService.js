// Build customer and administrator map snapshots from stored restaurant and agent data.
import { Restaurant, DeliveryAgent } from '../models/index.js';
import { boxFromCenter, boxPolygon, fromPoint } from '../utils/geo.js';
import { HttpError } from '../utils/httpError.js';
import { agentView, ensureAgents } from './agentService.js';
import { recentLog } from './assignmentLog.js';

// Translate invalid square boundaries into a safe input error.
export function mapBox({ lat, lng }, env) {
  if (lat === undefined && lng === undefined)
    throw new HttpError(400, 'LOCATION_REQUIRED', 'Supply a map center');
  try {
    return boxFromCenter(lat, lng, env.MAP_SIDE_KM);
  } catch {
    throw new HttpError(400, 'VALIDATION_ERROR', 'Unsupported map center', ['lat', 'lng']);
  }
}
// Include only the restaurant fields displayed on a customer map.
function publicPin({ id, name, location, cuisines, rating }) {
  return { id, name, location: fromPoint(location), cuisines, rating };
}
// Include visibility flags for the administrative map.
function adminPin({ id, name, location, status, isOpen }) {
  return { id, name, location: fromPoint(location), status, isOpen };
}
// Fill the area and load visible restaurants and recent local history.
export async function mapSnapshot(center, env) {
  const box = mapBox(center, env);
  const [agents, shops, events] = await Promise.all([
    ensureAgents(box, env),
    Restaurant.find({
      status: 'ACTIVE',
      isOpen: true,
      location: { $geoWithin: { $geometry: boxPolygon(box) } },
    }),
    recentLog(box),
  ]);
  return {
    center,
    sideKm: env.MAP_SIDE_KM,
    box,
    restaurants: shops.map(publicPin),
    agents,
    recentLog: events,
  };
}
// Prefer the last activation, falling back to creation order for older records.
export async function demoCenter() {
  const shop = await Restaurant.findOne({ status: 'ACTIVE' })
    .sort({ activatedAt: -1, createdAt: -1, _id: -1 })
    .select('location');
  if (!shop) throw new HttpError(404, 'NO_ACTIVE_RESTAURANTS', 'No active restaurants');
  return fromPoint(shop.location);
}
// Return all agents and up to one thousand restaurants without spawning anything.
export async function adminMap() {
  const [shops, agents] = await Promise.all([
    Restaurant.find().sort({ _id: 1 }).limit(1000),
    DeliveryAgent.find().sort({ _id: 1 }),
  ]);
  return { restaurants: shops.map(adminPin), agents: agents.map(agentView) };
}
