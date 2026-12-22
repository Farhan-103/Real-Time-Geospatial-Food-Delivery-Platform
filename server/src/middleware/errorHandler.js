// Turn application and parser failures into safe API responses.
import { HttpError } from '../utils/httpError.js';
// Keep stack traces, raw requests and database errors out of the response.
export function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);
  if (err instanceof HttpError) {
    const { code, message, details } = err;
    return res.status(err.status).json({ error: { code, message, details } });
  }
  if (err.type && [400, 413, 415].includes(err.status))
    return res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid JSON or body exceeds 100 KB',
        details: ['body'],
      },
    });
  res.status(500).json({ error: { code: 'INTERNAL', message: 'Internal server error' } });
}
