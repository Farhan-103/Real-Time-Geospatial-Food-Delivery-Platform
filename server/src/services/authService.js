// Authenticate HTTP requests and socket connections against the same user records.
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { User } from '../models/User.js';
import { HttpError, unauthenticated } from '../utils/httpError.js';
import { hashPassword } from '../utils/passwords.js';

// Expose only the fields in the public User shape.
export function publicUser(user) {
  const { id, name, email, role, mustChangePassword } = user;
  return { id, name, email, role, mustChangePassword };
}
// Sign the user's id and current role for a limited time.
function session(user, env) {
  const token = jwt.sign({ sub: user.id, role: user.role }, env.JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: env.JWT_EXPIRES_IN,
  });
  return { token, user: publicUser(user) };
}
// Create a customer regardless of extra input from the client.
export async function register({ name, email, password }, env) {
  const passwordHash = await hashPassword(password, env);
  try {
    return session(await User.create({ name, email, passwordHash, role: 'user' }), env);
  } catch (error) {
    // The unique index also covers simultaneous sign-ups.
    if (error.code === 11000) throw new HttpError(409, 'EMAIL_IN_USE', 'Email already in use');
    throw error;
  }
}
// Return a session or the same failure for all invalid logins.
export async function login({ email, password }, env) {
  const user = await User.findOne({ email, isActive: true }).select('+passwordHash');
  if (!user || !(await bcrypt.compare(password, user.passwordHash)))
    throw new HttpError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  return session(user, env);
}
// Verify the signature and load current permissions instead of trusting token roles.
export async function identify(token, env) {
  let payload;
  try {
    payload = jwt.verify(token, env.JWT_SECRET, { algorithms: ['HS256'] });
  } catch {
    throw unauthenticated();
  }
  if (
    typeof payload.sub !== 'string' ||
    !/^[a-f\d]{24}$/i.test(payload.sub) ||
    !Number.isInteger(payload.exp)
  )
    throw unauthenticated();
  const user = await User.findOne({ _id: payload.sub, isActive: true });
  if (!user) throw unauthenticated();
  return user;
}
// Replace a verified password once and lift the forced change gate.
export async function changePassword(user, { currentPassword, newPassword }, env) {
  const account = await User.findById(user.id).select('+passwordHash');
  if (!account || !(await bcrypt.compare(currentPassword, account.passwordHash)))
    throw new HttpError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  // A second change using the old password must not overwrite the winner.
  const result = await User.updateOne(
    { _id: user.id, passwordHash: account.passwordHash, isActive: true },
    {
      $set: { passwordHash: await hashPassword(newPassword, env), mustChangePassword: false },
    },
  );
  if (!result.matchedCount) throw unauthenticated();
  return { ok: true };
}
