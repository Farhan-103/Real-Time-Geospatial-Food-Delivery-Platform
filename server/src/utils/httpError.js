// Mark errors whose messages can safely reach the API client.
export class HttpError extends Error {
  // Carry a public status, code and optional field list to Express.
  constructor(status, code, message, details) {
    super(message);
    Object.assign(this, { status, code, details });
  }
}
// Return a single public error for every rejected identity.
export function unauthenticated() {
  return new HttpError(401, 'UNAUTHENTICATED', 'Authentication required');
}
// Return a permission error without exposing resource details.
export function forbidden() {
  return new HttpError(403, 'FORBIDDEN', 'Access denied');
}
