// Protect address operations with the account and customer role checks.
import { Router } from 'express';
import Joi from 'joi';
import { auth } from '../middleware/auth.js';
import { mustChangePasswordGate } from '../middleware/mustChangePasswordGate.js';
import { requireRole } from '../middleware/requireRole.js';
import { validate } from '../middleware/validate.js';
import { getAddress, saveAddress, deleteAddress } from '../controllers/meController.js';

const address = validate({
  lat: Joi.number().strict().min(-85).max(85).required(),
  lng: Joi.number().strict().min(-180).max(180).required(),
  note: Joi.string().trim().max(500).allow('').default(''),
});
export const meRoutes = Router();
meRoutes.use(auth, mustChangePasswordGate, requireRole('user'));
meRoutes
  .route('/address')
  .get(validate({}, 'query'), getAddress)
  .put(address, saveAddress)
  .delete(validate(), deleteAddress);
