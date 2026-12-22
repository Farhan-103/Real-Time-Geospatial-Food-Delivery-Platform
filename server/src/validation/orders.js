// Validate order actions and list queries before accessing the database.
import Joi from 'joi';
import { validate } from '../middleware/validate.js';
import { statuses } from '../models/fields.js';

const objectId = Joi.string().hex().length(24).lowercase().required();
export const id = validate({ id: objectId }, 'params');
const paging = {
  page: Joi.number()
    .integer()
    .min(1)
    .max(Math.floor(Number.MAX_SAFE_INTEGER / 50))
    .default(1),
  limit: Joi.number().integer().min(1).max(50).default(10),
};
export const page = validate(paging, 'query');
export const orderList = validate(
  { ...paging, status: Joi.string().valid(...statuses) },
  'query',
);
export const cart = validate({
  restaurantId: objectId,
  items: Joi.array()
    .min(1)
    .max(30)
    .items(
      Joi.object({
        menuItemId: objectId,
        qty: Joi.number().integer().min(1).max(20).strict().required(),
      }),
    )
    .required(),
  addressNote: Joi.string().trim().max(500).allow(''),
});
export const rejection = validate({ reason: Joi.string().trim().max(300).allow('') });
export const review = validate({
  rating: Joi.number().integer().min(1).max(5).strict().required(),
  comment: Joi.string().trim().max(500).allow('').default(''),
});
