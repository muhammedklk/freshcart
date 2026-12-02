import { ActivityLog } from '../models/ActivityLog.js';

const REDACTED_KEYS = new Set(['password', 'passwordHash', 'refreshToken', 'refreshTokens', 'accessToken', 'token', 'secret']);

function sanitizeChanges(value) {
  if (Array.isArray(value)) return value.map(sanitizeChanges);
  if (value && typeof value === 'object') {
    const safe = {};
    for (const [k, v] of Object.entries(value)) {
      if (REDACTED_KEYS.has(k)) continue;
      safe[k] = sanitizeChanges(v);
    }
    return safe;
  }
  return value;
}

export async function logAdminActivity({
  admin,
  action,
  entity,
  entityId = '',
  summary,
  changes = null,
  req = null,
}) {
  if (!admin?._id) return null;
  try {
    return await ActivityLog.create({
      admin: admin._id,
      adminName: admin.name || 'Admin',
      adminEmail: admin.email || '',
      action,
      entity,
      entityId: String(entityId || ''),
      summary,
      changes: changes ? sanitizeChanges(changes) : null,
      ipAddress: String(req?.ip || '').slice(0, 64),
    });
  } catch {
    // Audit logging should never crash primary business actions
    return null;
  }
}

