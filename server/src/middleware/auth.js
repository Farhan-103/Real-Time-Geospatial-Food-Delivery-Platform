// Load the current account for a protected HTTP route.
import { identify } from '../services/authService.js';
import { unauthenticated } from '../utils/httpError.js';
// Extract one bearer token and attach the verified user to the request.
export async function auth(req, res, next) {
  const match = /^Bearer (\S+)$/i.exec(req.get('Authorization') ?? '');
  if (!match) throw unauthenticated();
  req.user = await identify(match[1], req.app.locals.env);
  next();
}
