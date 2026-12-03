/**
 * Centralized API configuration.
 * Set VITE_API_BASE_URL (e.g. http://localhost:5000/api or http://localhost:5000/api/v1) in .env
 * to switch service repositories from local mock data to live backend endpoints.
 */
const hasViteEnv = Boolean(typeof import.meta !== 'undefined' && import.meta.env);

export function normalizeApiBase(rawValue, allowDefaultApi = hasViteEnv) {
  const raw = String(rawValue || '').trim().replace(/\/+$/, '');
  if (!raw || raw === '/') {
    return allowDefaultApi ? '/api' : '';
  }
  return raw.replace(/(\/api)+$/i, '/api');
}

export function resolveApiUrl(path = '', baseUrl = API_CONFIG.baseUrl) {
  const rawPath = String(path || '').trim();
  if (/^https?:\/\//i.test(rawPath)) {
    return rawPath;
  }
  const base = normalizeApiBase(baseUrl, false);
  const normalizedPath = rawPath ? (rawPath.startsWith('/') ? rawPath : `/${rawPath}`) : '';
  if (!base) {
    return normalizedPath || '/api';
  }
  if (base.toLowerCase().endsWith('/api') && /^\/api(\/|$|\?)/i.test(normalizedPath)) {
    return `${base}${normalizedPath.slice(4)}`;
  }
  return `${base}${normalizedPath}`;
}

export const API_CONFIG = {
  baseUrl: normalizeApiBase(hasViteEnv ? import.meta.env.VITE_API_BASE_URL : '', hasViteEnv),
  useMock: hasViteEnv ? import.meta.env.VITE_USE_MOCK_API === 'true' : true,
  timeoutMs: 25000,
  catalogLimit: 250,
  endpoints: {
    products: '/products',
    categories: '/categories',
    brands: '/brands',
    banners: '/banners',
    coupons: '/coupons',
    reviews: '/reviews',
    cart: '/cart',
    wishlist: '/wishlist',
    orders: '/orders',
    payments: '/payments',
    uploads: '/uploads',
    notifications: '/notifications',
    delivery: '/delivery',
    users: '/users/profile',
    addresses: '/addresses',
    auth: {
      login: '/auth/login',
      register: '/auth/register',
      refresh: '/auth/refresh',
      verifyEmail: '/auth/verify-email',
      resendVerification: '/auth/resend-verification',
      forgotPassword: '/auth/forgot-password',
      resetPassword: '/auth/reset-password',
      changePassword: '/auth/change-password',
      logout: '/auth/logout',
      me: '/auth/me',
    },
  },
};
