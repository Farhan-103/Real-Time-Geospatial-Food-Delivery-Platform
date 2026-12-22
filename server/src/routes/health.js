// Expose a public timestamp for local server checks.
import { Router } from 'express';
import { validate } from '../middleware/validate.js';
// Return the current UTC time inside the success envelope.
function health(req, res) {
  res.json({ data: { status: 'ok', time: new Date().toISOString() } });
}
export const healthRoutes = Router().get('/', validate({}, 'query'), health);
