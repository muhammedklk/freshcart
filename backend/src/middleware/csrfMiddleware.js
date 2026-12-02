import { isOriginAllowed } from '../config/cors.js';
import { ApiError } from '../utils/ApiError.js';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * Verifies Origin/Referer allowlist (plus same-domain host matching) for browser requests
 * without blocking server-to-server webhooks or Bearer API clients.
 */
export function csrfOriginGuard(req, _res, next) {
  if (!MUTATING_METHODS.has(req.method)) return next();
  if (req.originalUrl.startsWith('/api/payments/webhook') || req.originalUrl.startsWith('/api/v1/payments/webhook')) {
    return next();
  }

  const hasAuthCookies = Boolean(req.cookies?.fc_refresh_token || req.cookies?.fc_access_token);
  const origin = req.headers.origin;
  const referer = req.headers.referer;

  if (origin && !isOriginAllowed(origin, req)) {
    return next(new ApiError(403, `CSRF check failed: disallowed origin ${origin}`));
  }

  if (hasAuthCookies && !origin && referer) {
    let refererOrigin = '';
    try {
      refererOrigin = new URL(referer).origin;
    } catch {
      return next(new ApiError(403, 'CSRF check failed: disallowed referer header.'));
    }
    if (!isOriginAllowed(refererOrigin, req)) {
      return next(new ApiError(403, 'CSRF check failed: disallowed referer header.'));
    }
  }

  return next();
}

