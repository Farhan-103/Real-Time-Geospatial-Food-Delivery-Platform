// Connect checked HTTP requests to map snapshots and agent pool actions.
import { fromPoint } from '../utils/geo.js';
import { HttpError } from '../utils/httpError.js';
import { adminMap, demoCenter, mapBox, mapSnapshot } from '../services/mapService.js';
import { clearAgents, refreshAgents, spawnAgents } from '../services/agentService.js';

// Load the user's requested square and nearby markers.
export async function snapshot(req, res) {
  res.json({ data: await mapSnapshot(req.input, req.app.locals.env) });
}
// Return the newest active restaurant point for the demo location option.
export async function demo(req, res) {
  res.json({ data: await demoCenter() });
}
// Return only agents that were successfully moved.
export async function refresh(req, res) {
  const box = mapBox(req.input, req.app.locals.env);
  res.json({ data: { agents: await refreshAgents(box) } });
}
// Load the unrestricted map after the admin role guard.
export async function overview(req, res) {
  res.json({ data: await adminMap() });
}
// Add up to the requested number of agents in the chosen square.
export async function spawn(req, res) {
  const env = req.app.locals.env;
  const box = mapBox(req.input, env);
  res.json({ data: { agents: await spawnAgents(box, env, req.input.count) } });
}
// Report the number of free agents removed across all areas.
export async function clear(req, res) {
  res.json({ data: { deleted: await clearAgents() } });
}

// Only the authenticated customer's saved delivery point can trigger discovery.
export async function discover(req, res) {
  const location = req.user.deliveryAddress?.location;
  if (!location) throw new HttpError(400, 'ADDRESS_REQUIRED', 'Save a delivery address first');
  await req.app.locals.discover(fromPoint(location));
  res.sendStatus(204);
}
