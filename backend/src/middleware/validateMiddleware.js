import { ZodError } from 'zod';
import { ApiError } from '../utils/ApiError.js';

export function validate(schema, source = 'body') {
  return (req, _res, next) => {
    try {
      const parsed = schema.parse(req[source] || {});
      req[source] = parsed;
      next();
    } catch (error) {
      if (error instanceof ZodError) {
        const formatted = error.issues.map((issue) => ({
          field: issue.path.join('.'),
          message: issue.message,
        }));
        return next(new ApiError(400, formatted[0]?.message || 'Validation failed.', formatted));
      }
      return next(error);
    }
  };
}

