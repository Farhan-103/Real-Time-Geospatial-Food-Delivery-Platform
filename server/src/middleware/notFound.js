// Provide a consistent response for unknown endpoints.
import { HttpError } from '../utils/httpError.js';
// Pass an unmatched request to the normal JSON error handler.
export function notFound(req, res, next) {
  next(new HttpError(404, 'NOT_FOUND', 'Route not found'));
}
