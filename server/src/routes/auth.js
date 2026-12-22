// Bind the public and protected authentication endpoints to their controllers.
import { Router } from 'express';
import Joi from 'joi';
import { auth } from '../middleware/auth.js';
import { mustChangePasswordGate } from '../middleware/mustChangePasswordGate.js';
import { validate } from '../middleware/validate.js';
import { password } from '../utils/passwords.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import * as controller from '../controllers/authController.js';

const email = Joi.string()
  .trim()
  .lowercase()
  .email({ tlds: { allow: false } })
  .required();
const currentPassword = Joi.string().max(72, 'utf8').required();
// Build a router with an independent login limit for each app.
export function authRoutes(limits) {
  const router = Router();
  router.post(
    '/register',
    validate({ name: Joi.string().trim().min(2).max(60).required(), email, password }),
    asyncHandler(controller.register),
  );
  router.post(
    '/login',
    limits.login,
    validate({ email, password: currentPassword }),
    asyncHandler(controller.login),
  );
  router.get('/me', auth, mustChangePasswordGate, validate({}, 'query'), controller.me);
  router.post(
    '/change-password',
    auth,
    mustChangePasswordGate,
    validate({ currentPassword, newPassword: password.invalid(Joi.ref('currentPassword')) }),
    asyncHandler(controller.changePassword),
  );
  return router;
}
