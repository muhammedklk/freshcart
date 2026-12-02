import { ApiError } from '../utils/ApiError.js';

export function requireRole(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new ApiError(401, 'Authentication required.'));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(new ApiError(403, 'Forbidden: insufficient permissions for this resource.'));
    }
    return next();
  };
}

export function requirePermission(...neededPermissions) {
  return (req, _res, next) => {
    if (!req.user) return next(new ApiError(401, 'Authentication required.'));
    if (req.user.role !== 'admin') {
      return next(new ApiError(403, 'Forbidden: administrator privileges required.'));
    }
    const perms = req.user.permissions || [];
    // Legacy or primary seeded admins with empty array or 'all' carry full permissions
    if (!perms.length || perms.includes('all')) return next();
    const granted = neededPermissions.some((p) => perms.includes(p));
    if (!granted) {
      return next(new ApiError(403, `Forbidden: requires ${neededPermissions.join(' or ')} permission.`));
    }
    return next();
  };
}
