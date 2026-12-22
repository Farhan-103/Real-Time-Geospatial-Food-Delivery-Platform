// Keep temporary-password accounts on the two permitted auth routes.
import { HttpError } from '../utils/httpError.js';
// Check the exact method and route before allowing access.
export function mustChangePasswordGate(req, res, next) {
  const path = req.originalUrl.split('?')[0];
  const allowed =
    (req.method === 'GET' && path === '/api/auth/me') ||
    (req.method === 'POST' && path === '/api/auth/change-password');
  if (req.user.mustChangePassword && !allowed)
    throw new HttpError(403, 'PASSWORD_CHANGE_REQUIRED', 'Change your password first');
  next();
}
