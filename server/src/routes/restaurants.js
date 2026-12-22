// Separate customer detail routes from the admin restaurant management routes.
import { searchQuery, recommendationQuery } from '../validation/search.js';
import * as reviews from '../controllers/reviewsController.js';
import * as orderChecks from '../validation/orders.js';
import { Router } from 'express';
import Joi from 'joi';
import { auth } from '../middleware/auth.js';
import { mustChangePasswordGate } from '../middleware/mustChangePasswordGate.js';
import { requireRole } from '../middleware/requireRole.js';
import { validate } from '../middleware/validate.js';
import * as controller from '../controllers/restaurantsController.js';

const id = validate({ id: Joi.string().hex().length(24).required() }, 'params');
export const restaurantRoutes = Router();
restaurantRoutes.use(auth, mustChangePasswordGate, requireRole('user'));
// Match the named path before treating the next segment as a restaurant id.
restaurantRoutes.get('/', searchQuery, controller.nearby);
restaurantRoutes.get('/recommended', recommendationQuery, controller.recommendations);
restaurantRoutes.get('/:id', id, controller.restaurant);
restaurantRoutes.get('/:id/menu', id, controller.menu);

const filters = validate(
  {
    status: Joi.string().valid(
      'UNCLAIMED',
      'PENDING_CLAIM',
      'APPROVED',
      'ACTIVE',
      'SUSPENDED',
    ),
    q: Joi.string().trim().max(200).allow(''),
    page: Joi.number().integer().min(1).default(1),
    limit: Joi.number().integer().min(1).max(50).default(10),
  },
  'query',
);
// This subrouter inherits the admin guards from routes/admin.js.
export const restaurantAdminRoutes = Router();
restaurantAdminRoutes.get('/', filters, controller.list);
restaurantAdminRoutes.post('/:id/suspend', validate(), id, controller.suspend);
restaurantAdminRoutes.post('/:id/unsuspend', validate(), id, controller.unsuspend);

restaurantRoutes.get('/:id/reviews', id, orderChecks.page, reviews.list);
