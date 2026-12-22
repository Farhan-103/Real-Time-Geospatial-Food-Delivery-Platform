// Protect shared map actions and define validated admin management routes.
import { Router } from 'express';
import Joi from 'joi';
import { auth } from '../middleware/auth.js';
import { mustChangePasswordGate } from '../middleware/mustChangePasswordGate.js';
import { requireRole } from '../middleware/requireRole.js';
import { validate } from '../middleware/validate.js';
import * as map from '../controllers/mapController.js';

const lat = Joi.number().min(-85).max(85);
const lng = Joi.number().min(-180).max(180);
const center = { lat: lat.strict().required(), lng: lng.strict().required() };

// Authenticate first so the refresh limiter uses a verified user id.
export function mapRoutes(limits) {
  const router = Router();
  router.use(auth, mustChangePasswordGate, requireRole('user', 'admin'));
  router.post('/discover', requireRole('user'), limits.discovery, validate(), map.discover);
  router.get('/', validate({ lat, lng }, 'query'), map.snapshot);
  router.get('/demo-center', validate({}, 'query'), map.demo);
  router.post('/refresh-agents', limits.refresh, validate(center), map.refresh);
  return router;
}
// These routes inherit authentication and admin checks from the admin router.
export const agentAdminRoutes = Router();
agentAdminRoutes.get('/map', validate({}, 'query'), map.overview);
agentAdminRoutes.post(
  '/agents/spawn',
  validate({ ...center, count: Joi.number().integer().positive().strict() }),
  map.spawn,
);
agentAdminRoutes.delete('/agents', validate(), map.clear);
