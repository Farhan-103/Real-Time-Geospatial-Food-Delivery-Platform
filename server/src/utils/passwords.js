// Share password checks between account creation and password changes.
import bcrypt from 'bcryptjs';
import { randomBytes } from 'node:crypto';
import Joi from 'joi';
// Reject inputs that bcrypt would silently truncate after 72 bytes.
export const password = Joi.string()
  .min(8)
  .max(72, 'utf8')
  .pattern(/[a-zA-Z]/)
  .pattern(/[0-9]/)
  .required();
// Return a new random password satisfying the login policy.
export function makePassword() {
  let value;
  do {
    value = randomBytes(24).toString('base64url');
  } while (password.validate(value).error);
  return value;
}
// Hash a password with the configured work factor.
export function hashPassword(value, env) {
  return bcrypt.hash(value, env.BCRYPT_ROUNDS);
}
