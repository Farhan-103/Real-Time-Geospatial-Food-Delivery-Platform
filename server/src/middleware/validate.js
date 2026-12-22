// Put only checked fields in req.input for controllers.
import Joi from 'joi';
import { HttpError } from '../utils/httpError.js';
// Build a Joi validator for the chosen part of an Express request.
export function validate(fields = {}, source = 'body') {
  const schema = Joi.object(fields).required();
  // Strip unknown fields and report field names without their values.
  return function checkInput(req, res, next) {
    const { value, error } = schema.validate(req[source] ?? {}, {
      abortEarly: false,
      stripUnknown: true,
    });
    if (error) {
      const details = [];
      for (const issue of error.details) details.push(issue.path.join('.') || source);
      throw new HttpError(400, 'VALIDATION_ERROR', 'Invalid input', details);
    }
    req.input = value;
    next();
  };
}
