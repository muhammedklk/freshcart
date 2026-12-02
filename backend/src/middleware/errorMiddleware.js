import multer from 'multer';
import { ZodError } from 'zod';
import { env } from '../config/env.js';
import { sendError } from '../utils/ApiResponse.js';

export function notFoundHandler(req, res) {
  return sendError(res, {
    statusCode: 404,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
}

export function errorHandler(err, req, res, _next) {
  let statusCode = err?.statusCode || 500;
  let message = err?.message || 'Internal server error';
  let errors = err?.errors;

  if (err instanceof multer.MulterError) {
    statusCode = 400;
    message = err.code === 'LIMIT_FILE_SIZE'
      ? 'Uploaded image exceeds the 5 MB file limit.'
      : err.message;
  } else if (err instanceof ZodError) {
    statusCode = 400;
    errors = err.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
    message = errors[0]?.message || 'Validation error';
  } else if (err?.name === 'ValidationError') {
    statusCode = 400;
    errors = Object.values(err.errors || {}).map((e) => ({ field: e.path, message: e.message }));
    message = errors[0]?.message || 'Database validation error';
  } else if (err?.name === 'CastError') {
    statusCode = 400;
    message = `Invalid identifier format for ${err.path || 'parameter'}`;
  } else if (err?.code === 11000) {
    statusCode = 409;
    const field = Object.keys(err.keyPattern || {})[0] || 'record';
    message = `A ${field} with that value already exists.`;
  }

  if (statusCode >= 500) {
    console.error('[Error]', {
      method: req.method,
      path: req.originalUrl,
      message,
      ...(env.isProd ? {} : { stack: err?.stack }),
    });
    if (env.isProd) {
      message = 'An unexpected server error occurred.';
      errors = undefined;
    }
  }

  return sendError(res, { statusCode, message, errors });
}

