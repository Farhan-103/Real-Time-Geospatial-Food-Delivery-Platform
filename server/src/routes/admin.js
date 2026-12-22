// Restrict ownership decisions to active administrators.
import { agentAdminRoutes } from './map.js';
import { reassign } from '../controllers/deliveryController.js';
import { rememberMount } from '../utils/logger.js';
import { restaurantAdminRoutes } from './restaurants.js';
import * as reviews from '../controllers/reviewsController.js';
import * as orderChecks from '../validation/orders.js';
import * as orders from '../controllers/ordersController.js';
import { Router } from 'express';
import Joi from 'joi';
import { validate } from '../middleware/validate.js';
import { auth } from '../middleware/auth.js';
import { mustChangePasswordGate } from '../middleware/mustChangePasswordGate.js';
import { requireRole } from '../middleware/requireRole.js';
import * as admin from '../controllers/adminController.js';

const filters = validate(
  {
    status: Joi.string().valid('PENDING', 'APPROVED', 'REJECTED'),
    page: Joi.number().integer().min(1).default(1),
    limit: Joi.number().integer().min(1).max(50).default(10),
  },
  'query',
);
const claimId = validate(
  { id: Joi.string().hex().length(24).lowercase().required() },
  'params',
);
export const adminRoutes = Router();
adminRoutes.use(auth, mustChangePasswordGate, requireRole('admin'));
adminRoutes.use('/restaurants', rememberMount, restaurantAdminRoutes);
adminRoutes.get('/claims', filters, admin.claims);
// Validate params last so req.input contains only the trusted claim id.
adminRoutes.post('/claims/:id/approve', validate(), claimId, admin.approve);
adminRoutes.post(
  '/claims/:id/reject',
  validate({ reason: Joi.string().trim().max(300).allow('') }),
  claimId,
  admin.reject,
);

adminRoutes.get('/orders', orderChecks.orderList, orders.list);
adminRoutes.post('/demo/seed-reviews', validate(), reviews.seed);
adminRoutes.delete('/demo/reviews', validate(), reviews.clear);

adminRoutes.post('/orders/:id/reassign', validate(), orderChecks.id, reassign);
adminRoutes.use(agentAdminRoutes);
