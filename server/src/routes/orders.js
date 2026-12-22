// Guard order placement and actions while allowing authorized roles to read details.
import { Router } from 'express';
import { auth } from '../middleware/auth.js';
import { mustChangePasswordGate } from '../middleware/mustChangePasswordGate.js';
import { requireRole } from '../middleware/requireRole.js';
import { validate } from '../middleware/validate.js';
import * as check from '../validation/orders.js';
import * as orders from '../controllers/ordersController.js';
import { rate } from '../controllers/reviewsController.js';

// Use the app's per-customer order limiter after authenticating the user.
export function orderRoutes(limits) {
  const router = Router();
  const customer = requireRole('user');
  router.use(auth, mustChangePasswordGate);
  router.post('/', customer, limits.orders, check.cart, orders.place);
  router.get('/my', customer, check.page, orders.list);
  router.get(
    '/:id',
    requireRole('user', 'restaurant', 'admin', 'delivery'),
    check.id,
    orders.detail,
  );
  router.post('/:id/cancel', customer, check.id, validate(), orders.action('cancel'));
  router.post('/:id/review', customer, check.id, check.review, rate);
  return router;
}
