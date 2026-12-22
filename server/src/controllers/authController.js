// Translate validated HTTP requests into authentication service calls.
import * as service from '../services/authService.js';
// Return a new customer session with status 201.
export async function register(req, res) {
  res.status(201).json({ data: await service.register(req.input, req.app.locals.env) });
}
// Return the signed session for valid credentials.
export async function login(req, res) {
  res.json({ data: await service.login(req.input, req.app.locals.env) });
}
// Return the current user without private account fields.
export function me(req, res) {
  res.json({ data: { user: service.publicUser(req.user) } });
}
// Verify the old password and return the change result.
export async function changePassword(req, res) {
  res.json({ data: await service.changePassword(req.user, req.input, req.app.locals.env) });
}
