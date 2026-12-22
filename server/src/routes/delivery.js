// Restrict tasks and offer decisions to the shared delivery account.
import { Router } from 'express';
import Joi from 'joi';
import { auth } from '../middleware/auth.js';
import { mustChangePasswordGate } from '../middleware/mustChangePasswordGate.js';
import { requireRole } from '../middleware/requireRole.js';
import { validate } from '../middleware/validate.js';
import * as delivery from '../controllers/deliveryController.js';

const id = Joi.string().hex().length(24).lowercase();
const params = validate({ orderId: id.required() }, 'params');
// Older clients send an empty body. A displayed agent and deadline can identify a stale card.
const offer = validate({ agentId: id, expiresAt: Joi.string().isoDate() });
export const deliveryRoutes = Router();
deliveryRoutes.use(auth, mustChangePasswordGate, requireRole('delivery'));
deliveryRoutes.get('/tasks', validate({}, 'query'), delivery.list);
deliveryRoutes.post('/offers/:orderId/accept', params, offer, delivery.accept);
deliveryRoutes.post('/offers/:orderId/decline', params, offer, delivery.decline);
deliveryRoutes.post('/orders/:orderId/pickup', validate(), params, delivery.pickup);
deliveryRoutes.post('/orders/:orderId/deliver', validate(), params, delivery.deliver);
