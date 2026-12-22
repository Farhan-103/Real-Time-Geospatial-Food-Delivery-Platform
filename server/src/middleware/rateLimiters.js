// Build per-app request limits for current and future API routes.
import { rateLimit } from 'express-rate-limit';
const minute = 60000;
// Use the authenticated database id for limits shared across a user's devices.
function userKey(req) {
  return req.user.id;
}
// Return a limiter keyed by IP unless the route requires a user key.
function limit(windowMs, max, perUser = false) {
  return rateLimit({
    windowMs,
    limit: max,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    ...(perUser ? { keyGenerator: userKey } : {}),
    message: { error: { code: 'RATE_LIMITED', message: 'Too many requests' } },
  });
}
// Each app owns its counters so test and server traffic never mix.
export function rateLimiters(env) {
  return {
    global: limit(env.RATE_LIMIT_WINDOW_MINUTES * minute, env.RATE_LIMIT_MAX),
    login: limit(15 * minute, 10),
    claims: limit(60 * minute, 5),
    discovery: limit(minute, 10, true),
    geoSearch: limit(minute, 10, true),
    refresh: limit(2000, 1, true),
    orders: limit(minute, 10, true),
  };
}
