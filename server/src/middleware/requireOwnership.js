// Check resource ownership after a role guard.
import { forbidden } from '../utils/httpError.js';
// Accept a function that loads the owner id from a trusted record.
export function requireOwnership(loadOwner) {
  // Reject missing or unrelated resources before the handler runs.
  return async function checkOwner(req, res, next) {
    const owner = await loadOwner(req);
    if (!owner || String(owner) !== req.user.id) throw forbidden();
    next();
  };
}
