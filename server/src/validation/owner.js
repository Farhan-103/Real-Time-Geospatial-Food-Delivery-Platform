// Limit profile and menu writes to fields the owner may edit.
import Joi from 'joi';
import { validate } from '../middleware/validate.js';
import { menuTemplates } from '../data/menuTemplates.js';
import { HttpError } from '../utils/httpError.js';

// Strict numbers prevent silent rounding or conversion of string prices.
const money = Joi.number().min(0).precision(2).strict();
const description = Joi.string().trim().max(500).allow('');
export const profile = validate({
  description,
  cuisines: Joi.array().items(Joi.string().trim().lowercase().max(60)).unique(),
  priceForTwo: money,
  avgDeliveryTime: Joi.number().min(0).strict(),
});
const item = {
  name: Joi.string().trim().max(120),
  description,
  price: money,
  category: Joi.string().trim().max(60).allow(''),
  isVeg: Joi.boolean().strict(),
  isAvailable: Joi.boolean().strict(),
};
export const createItem = validate({
  ...item,
  name: item.name.required(),
  price: item.price.required(),
});
export const updateItem = validate(item);
export const sample = validate({
  template: Joi.string()
    .trim()
    .lowercase()
    .valid(...Object.keys(menuTemplates)),
});
export const open = validate({ isOpen: Joi.boolean().strict().required() });
export const itemId = validate({ itemId: Joi.string().hex().length(24).required() }, 'params');
// Reject a patch if stripping protected or unknown fields left no changes.
export function requireChanges(req, res, next) {
  if (!Object.keys(req.input).length)
    throw new HttpError(400, 'VALIDATION_ERROR', 'No editable fields supplied', ['body']);
  next();
}
