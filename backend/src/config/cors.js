import { env } from './env.js';
import { ApiError } from '../utils/ApiError.js';

export function isSameRequestOrigin(origin, req) {
  if (!origin || !req) return false;
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim().toLowerCase();
  if (!host) return false;
  try {
    const parsedOrigin = new URL(origin);
    return parsedOrigin.host.toLowerCase() === host;
  } catch {
    return false;
  }
}

export function isOriginAllowed(origin, req = null) {
  if (!origin) return true;
  const normalized = origin.replace(/\/+$/, '');
  if (env.clientUrls.includes(normalized)) return true;
  if (isSameRequestOrigin(normalized, req)) return true;
  return false;
}

export function corsOptionsDelegate(req, callback) {
  const origin = req.headers.origin;
  if (isOriginAllowed(origin, req)) {
    return callback(null, {
      origin: true,
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key', 'X-Requested-With'],
    });
  }
  return callback(new ApiError(403, `CORS policy blocked origin: ${origin}`));
}

export const corsOptions = {
  origin(origin, callback) {
    if (isOriginAllowed(origin)) return callback(null, true);
    return callback(new ApiError(403, `CORS policy blocked origin: ${origin}`));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key', 'X-Requested-With'],
};

