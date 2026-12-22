// Accept explicit place searches from authenticated customers.
import { Router } from 'express';
import Joi from 'joi';
import { auth } from '../middleware/auth.js';
import { mustChangePasswordGate } from '../middleware/mustChangePasswordGate.js';
import { requireRole } from '../middleware/requireRole.js';
import { validate } from '../middleware/validate.js';
import { search } from '../controllers/geoController.js';

// Apply the per-user limiter after authentication supplies the user id.
export function geoRoutes(limits) {
  return Router().post(
    '/search',
    auth,
    mustChangePasswordGate,
    requireRole('user'),
    limits.geoSearch,
    validate({ q: Joi.string().trim().max(200).required() }),
    search,
  );
}
