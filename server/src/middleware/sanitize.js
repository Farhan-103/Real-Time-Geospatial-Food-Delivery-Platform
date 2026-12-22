// Reject unsafe document keys before requests reach validation or MongoDB.
import { HttpError } from '../utils/httpError.js';
// Walk nested objects and arrays without using the call stack.
export function sanitize(req, res, next) {
  const pending = [req.body, req.query];
  while (pending.length) {
    const item = pending.pop();
    if (!item || typeof item !== 'object') continue;
    for (const [key, value] of Object.entries(item)) {
      // Brackets can represent nested fields in query strings.
      if (key.includes('.') || /(^|\[)\$/.test(key))
        throw new HttpError(400, 'VALIDATION_ERROR', 'Invalid input', ['key']);
      pending.push(value);
    }
  }
  next();
}
