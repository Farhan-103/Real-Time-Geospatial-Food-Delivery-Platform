// Map checked delivery and admin requests to assignment operations.
import { tasks } from '../services/deliveryViews.js';
import { respond, finishStep } from '../services/deliveryService.js';
import { start } from '../services/assignmentService.js';
import { withOrder } from '../jobs/timers.js';
import { views } from '../services/orderViews.js';

// Return the current shared console snapshot.
export async function list(req, res) {
  res.json({ data: await tasks() });
}
// Accept the selected offer and return its private task details.
export async function accept(req, res) {
  res.json({
    data: await respond(req.params.orderId.toLowerCase(), true, req.input, req.app.locals.env),
  });
}
// Decline the selected offer and continue searching.
export async function decline(req, res) {
  res.json({
    data: await respond(
      req.params.orderId.toLowerCase(),
      false,
      req.input,
      req.app.locals.env,
    ),
  });
}
// Pick up only a ready assigned order.
export async function pickup(req, res) {
  res.json({ data: await finishStep(req.input.orderId, false) });
}
// Complete a picked-up delivery and release the agent.
export async function deliver(req, res) {
  res.json({ data: await finishStep(req.input.orderId, true) });
}
// Restart only an exhausted assignment and return the admin order view.
export async function reassign(req, res) {
  const { id } = req.input;
  const order = await withOrder(id, start.bind(null, id, req.app.locals.env, 'NO_AGENT'));
  res.json({ data: (await views([order], 'admin'))[0] });
}
