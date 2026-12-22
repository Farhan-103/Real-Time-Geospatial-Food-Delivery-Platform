// Handle customer orders, role-scoped lists and restaurant decisions.
import { placeOrder } from '../services/orderService.js';
import { getOrder, listOrders } from '../services/orderViews.js';
import { transition } from '../services/orderTransitions.js';

// Return the new customer order using only checked cart fields.
export async function place(req, res) {
  res.status(201).json({ data: await placeOrder(req.user, req.input, req.app.locals.env) });
}
// Return a single order in the requesting account's view.
export async function detail(req, res) {
  res.json({ data: await getOrder(req.input.id, req.user) });
}
// Return one page filtered by the authenticated customer or restaurant.
export async function list(req, res) {
  res.json(await listOrders(req.user, req.shop, req.input));
}
// Bind a fixed action name to an authorized route.
export function action(name) {
  // Apply the transition to the validated path id and return the updated order.
  return async function handle(req, res) {
    res.json({
      data: await transition(
        req.params.id,
        name,
        req.user,
        req.shop,
        req.input.reason,
        req.app.locals.env,
      ),
    });
  };
}
