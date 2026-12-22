// Check customer search query strings before building aggregation stages.
import Joi from 'joi';
import { validate } from '../middleware/validate.js';

const center = { lat: Joi.number().min(-85).max(85), lng: Joi.number().min(-180).max(180) };
export const recommendationQuery = validate(center, 'query');

// Reject blank comma entries and labels longer than the owner cuisine limit.
function cuisineList(value, helpers) {
  for (const label of value.split(',')) {
    if (!label.trim() || label.trim().length > 60) return helpers.error('any.invalid');
  }
  return value;
}
export const searchQuery = validate(
  {
    ...center,
    cuisine: Joi.string().trim().custom(cuisineList),
    minRating: Joi.number().min(0).max(5),
    maxPrice: Joi.number().min(0),
    maxTime: Joi.number().min(0),
    q: Joi.string().trim().max(200).allow(''),
    sort: Joi.string().valid('distance', 'rating', 'time', 'price').default('distance'),
    page: Joi.number()
      .integer()
      .min(1)
      .max(Math.floor(Number.MAX_SAFE_INTEGER / 50))
      .default(1),
    limit: Joi.number().integer().min(1).max(50).default(10),
  },
  'query',
);
