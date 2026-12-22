// Validate public claim requests and share one IP limit across both actions.
import { Router } from 'express';
import Joi from 'joi';
import { validate } from '../middleware/validate.js';
import { restaurants, submitClaim } from '../controllers/claimsController.js';

const details = validate({
  restaurantId: Joi.string().hex().length(24).required(),
  ownerName: Joi.string().trim().min(2).max(60).required(),
  ownerEmail: Joi.string()
    .trim()
    .lowercase()
    .email({ tlds: { allow: false } })
    .required(),
  phone: Joi.string()
    .trim()
    .pattern(/^\+?[\d ()-]{6,30}$/)
    .pattern(/^(?:\D*\d){6,15}\D*$/)
    .required(),
  note: Joi.string().trim().max(300).allow('').default(''),
});
// Build a public router that accepts only the claim form and a name search.
export function claimRoutes(limits) {
  const router = Router();
  router.get(
    '/restaurants',
    limits.claims,
    validate({ q: Joi.string().trim().allow('').max(200) }, 'query'),
    restaurants,
  );
  router.post('/', limits.claims, details, submitClaim);
  return router;
}
