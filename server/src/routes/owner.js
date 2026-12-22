// Authenticate and check restaurant ownership before every owner action.
import * as reviews from '../controllers/reviewsController.js';
import * as orderChecks from '../validation/orders.js';
import * as orders from '../controllers/ordersController.js';
import { Router } from 'express';
import { auth } from '../middleware/auth.js';
import { mustChangePasswordGate } from '../middleware/mustChangePasswordGate.js';
import { requireRole } from '../middleware/requireRole.js';
import { validate } from '../middleware/validate.js';
import * as owner from '../controllers/ownerController.js';
import * as check from '../validation/owner.js';

export const ownerRoutes = Router();
ownerRoutes.use(auth, mustChangePasswordGate, requireRole('restaurant'), owner.ownRestaurant);
ownerRoutes.get('/restaurant', validate({}, 'query'), owner.profile);
ownerRoutes.patch('/restaurant', check.profile, check.requireChanges, owner.edit);
ownerRoutes.post('/restaurant/go-live', validate(), owner.activate);
ownerRoutes.patch('/restaurant/open', check.open, owner.toggle);
ownerRoutes.get('/menu', validate({}, 'query'), owner.list);
ownerRoutes.post('/menu', check.createItem, owner.add);
ownerRoutes.post('/menu/sample', check.sample, owner.sample);
ownerRoutes.patch(
  '/menu/:itemId',
  check.itemId,
  check.updateItem,
  check.requireChanges,
  owner.update,
);
ownerRoutes.delete('/menu/:itemId', check.itemId, owner.remove);

// All these actions inherit the restaurant role and ownership checks above.
ownerRoutes.get('/orders', orderChecks.orderList, orders.list);
for (const action of ['accept', 'reject', 'preparing', 'ready']) {
  const body = action === 'reject' ? orderChecks.rejection : validate();
  ownerRoutes.post('/orders/:id/' + action, orderChecks.id, body, orders.action(action));
}
ownerRoutes.get('/reviews', orderChecks.page, reviews.list);
