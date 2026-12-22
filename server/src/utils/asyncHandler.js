// Send rejected route promises to the shared error handler.
export function asyncHandler(handler) {
  // Run the supplied handler with the current request.
  return function handle(req, res, next) {
    return Promise.resolve(handler(req, res, next)).catch(next);
  };
}
