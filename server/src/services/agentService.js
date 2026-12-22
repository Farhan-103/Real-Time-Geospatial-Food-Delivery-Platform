// Maintain one local pool of demo agents for map views, admin actions and order placement.
import { Counter, DeliveryAgent } from '../models/index.js';
import { fromPoint, randomPointInBox, toPoint, boxPolygon } from '../utils/geo.js';
import { emitToRoom } from '../sockets/realtime.js';

const rooms = ['map', 'admin'];
let tail = Promise.resolve();
// Serialize count, eviction and insertion so simultaneous requests cannot fill the same gap twice.
function exclusive(task) {
  const work = tail.then(task);
  // Keep future tasks running after a rejected request.
  tail = work.then(Boolean, Boolean);
  return work;
}
// Return only public agent fields and named coordinates.
export function agentView({ id, code, location, status, currentOrder }) {
  return {
    id,
    code,
    location: fromPoint(location),
    status,
    orderId: currentOrder ? String(currentOrder) : null,
  };
}
// Notify both rooms after a status change has been saved.
export function publishAgentStatus(agent) {
  emitToRoom(rooms, 'agent:status', { agent: agentView(agent) });
}
// Convert a random map position to a MongoDB point.
function position(box) {
  const { lat, lng } = randomPointInBox(box);
  return toPoint(lat, lng);
}
// Use the same polygon for counting, moving and reading agents.
function inside(box) {
  return { location: { $geoWithin: { $geometry: boxPolygon(box) } } };
}
// Delete only agents still free at write time and report only confirmed deletions.
async function removeFree(filter, limit) {
  const ids = [];
  while (ids.length < limit) {
    const removed = await DeliveryAgent.findOneAndDelete(
      { ...filter, status: 'FREE' },
      { sort: { createdAt: 1, _id: 1 } },
    );
    if (!removed) break;
    ids.push(removed.id);
  }
  if (ids.length) emitToRoom(rooms, 'agents:removed', { ids });
  return ids.length;
}
// Make space by removing the oldest free agents outside the requested area.
async function spawn(box, wanted, cap) {
  if (wanted <= 0) return [];
  const total = await DeliveryAgent.countDocuments();
  const shortage = total + wanted - cap;
  const removed = shortage > 0 ? await removeFree({ $nor: [inside(box)] }, shortage) : 0;
  const count = Math.min(wanted, cap - total + removed);
  if (count <= 0) return [];
  // Reserve a consecutive range in one atomic increment. Deleted codes are never reused.
  const counter = await Counter.findOneAndUpdate(
    { _id: 'deliveryAgent' },
    { $inc: { seq: count } },
    { upsert: true, new: true },
  );
  const batch = [];
  for (let i = counter.seq - count + 1; i <= counter.seq; i++) {
    batch.push({ code: 'D' + i, location: position(box), status: 'FREE', isDemo: true });
  }
  const agents = (await DeliveryAgent.insertMany(batch)).map(agentView);
  emitToRoom(rooms, 'agents:refreshed', { agents });
  return agents;
}
// Fill only the missing slots and read the whole square before another area can evict agents.
export function ensureAgents(box, env, n = env.AGENTS_PER_AREA) {
  // Count every status since busy agents also belong to this area.
  async function fill() {
    const filter = inside(box);
    const present = await DeliveryAgent.countDocuments(filter);
    await spawn(box, n - present, env.AGENTS_GLOBAL_CAP);
    return (await DeliveryAgent.find(filter).sort({ _id: 1 })).map(agentView);
  }
  return exclusive(fill);
}
// An explicit admin spawn adds agents even when the normal target is already met.
export function spawnAgents(box, env, count = env.AGENTS_PER_AREA) {
  return exclusive(spawn.bind(null, box, count, env.AGENTS_GLOBAL_CAP));
}
// Clear only free agents across all areas and return the number deleted.
export function clearAgents() {
  return exclusive(removeFree.bind(null, {}, Infinity));
}
// Randomize free positions within this square, preserving all other agents.
export function refreshAgents(box) {
  // Check status again at each write in case the assignment service claimed an agent.
  async function move() {
    const filter = { ...inside(box), status: 'FREE' };
    const rows = await DeliveryAgent.find(filter).select('_id');
    const agents = [];
    for (const row of rows) {
      const moved = await DeliveryAgent.findOneAndUpdate(
        { ...filter, _id: row.id },
        { $set: { location: position(box) } },
        { new: true, runValidators: true },
      );
      if (moved) agents.push(agentView(moved));
    }
    if (agents.length) emitToRoom(rooms, 'agents:refreshed', { agents });
    return agents;
  }
  return exclusive(move);
}
