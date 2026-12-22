// Format HTTP access logs without user-provided values.
import morgan from 'morgan';
// Save the fixed router prefix before Express unwinds it on a route error.
export function rememberMount(req, res, next) {
  res.locals.mount = req.baseUrl;
  next();
}
// Use the route template to exclude private ids and query strings.
function format(tokens, req, res) {
  const prefix = res.locals.mount ?? '';
  const path = req.route ? prefix + req.route.path : '[unmatched]';
  return [
    tokens.method(req, res),
    path,
    tokens.status(req, res),
    tokens['response-time'](req, res) + ' ms',
  ].join(' ');
}
export const logger = morgan(format);
