// Restrict authenticated HTTP routes to their documented roles.
import { forbidden } from '../utils/httpError.js';
// Build a route guard from the allowed roles.
export function requireRole(...roles) {
  // Pass requests only when the database role is allowed.
  return function checkRole(req, res, next) {
    if (!roles.includes(req.user.role)) throw forbidden();
    next();
  };
}
