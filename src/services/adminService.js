import { API_CONFIG, resolveApiUrl } from '../config/api.js';
import { ApiError, unwrapEnvelope } from './apiClient.js';

const ADMIN_TOKEN_KEY = 'freshcart-admin-access-token';
let adminMemoryToken = '';
let adminRefreshPromise = null;
const unauthorizedListeners = new Set();

export function onAdminUnauthorized(listener) {
  unauthorizedListeners.add(listener);
  return () => unauthorizedListeners.delete(listener);
}

export function setAdminToken(token) {
  adminMemoryToken = token || '';
  try {
    if (adminMemoryToken) sessionStorage.setItem(ADMIN_TOKEN_KEY, adminMemoryToken);
    else sessionStorage.removeItem(ADMIN_TOKEN_KEY);
  } catch {
    // Ignore sessionStorage restrictions
  }
}

export function getAdminToken() {
  if (adminMemoryToken) return adminMemoryToken;
  try {
    return sessionStorage.getItem(ADMIN_TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function getAdminApiBase() {
  return API_CONFIG.baseUrl || '/api';
}

async function refreshAdminAccessToken() {
  if (adminRefreshPromise) return adminRefreshPromise;
  adminRefreshPromise = (async () => {
    try {
      const res = await fetch(resolveApiUrl('/auth/refresh', getAdminApiBase()), {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
      });
      if (!res.ok) return false;
      const body = await res.json();
      const data = unwrapEnvelope(body);
      if (data?.accessToken && data?.user?.role === 'admin') {
        setAdminToken(data.accessToken);
        return true;
      }
      return false;
    } catch {
      return false;
    } finally {
      adminRefreshPromise = null;
    }
  })();
  return adminRefreshPromise;
}

export async function adminRequest(path, options = {}, { rawEnvelope = false, _retried = false } = {}) {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), API_CONFIG.timeoutMs);
  const token = getAdminToken();
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;

  try {
    const response = await fetch(resolveApiUrl(path, getAdminApiBase()), {
      credentials: 'include',
      ...options,
      headers: {
        ...(!isFormData ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(options.headers || {}),
      },
      signal: options.signal || controller.signal,
    });

    const isLoginOrRefresh = path.includes('/auth/login') || path.includes('/auth/refresh');
    if (response.status === 401 && !_retried && !isLoginOrRefresh) {
      const ok = await refreshAdminAccessToken();
      if (ok) {
        window.clearTimeout(timer);
        return adminRequest(path, options, { rawEnvelope, _retried: true });
      }
      setAdminToken('');
      unauthorizedListeners.forEach((fn) => fn());
    }

    const contentType = response.headers.get('content-type') || '';
    const payload = contentType.includes('application/json') ? await response.json() : await response.text();

    if (!response.ok) {
      throw new ApiError(payload?.message || `Request failed (${response.status})`, response.status, payload);
    }

    return rawEnvelope ? payload : unwrapEnvelope(payload);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    const isNetwork = error?.message === 'Failed to fetch' || error?.name === 'TypeError';
    throw new ApiError(
      error.name === 'AbortError'
        ? 'Request timed out'
        : isNetwork
          ? 'Cannot connect to the backend server. Start the backend API (npm run dev:memory or npm run dev inside backend/) and try again.'
          : error.message || 'Network error',
      0,
    );
  } finally {
    window.clearTimeout(timer);
  }
}

const qs = (params = {}) => {
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') sp.set(k, String(v));
  });
  const str = sp.toString();
  return str ? `?${str}` : '';
};

export const adminService = {
  // Auth
  async login({ email, password }) {
    const data = await adminRequest('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    if (data?.user?.role !== 'admin') {
      throw new ApiError('Access denied: Administrator privileges required.', 403);
    }
    if (data?.accessToken) setAdminToken(data.accessToken);
    return data.user;
  },

  async fetchSession() {
    if (!getAdminToken()) {
      const ok = await refreshAdminAccessToken();
      if (!ok) return null;
    }
    const user = await adminRequest('/auth/me');
    if (!user || user.role !== 'admin') return null;
    return user;
  },

  async logout() {
    try {
      await adminRequest('/auth/logout', { method: 'POST' });
    } catch {
      // Ignore network errors during logout
    }
    setAdminToken('');
  },

  async changePassword({ currentPassword, newPassword }) {
    const data = await adminRequest('/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    if (data?.accessToken) setAdminToken(data.accessToken);
    return data;
  },

  // Overview & Reports
  getDashboardStats: (params) => adminRequest(`/admin/stats${qs(params)}`),
  getReports: (params) => adminRequest(`/admin/reports${qs(params)}`),

  // Products
  listProducts: (params) => adminRequest(`/admin/products${qs(params)}`, {}, { rawEnvelope: true }),
  createProduct: (payload) => adminRequest('/admin/products', { method: 'POST', body: JSON.stringify(payload) }),
  updateProduct: (id, payload) => adminRequest(`/admin/products/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(payload) }),
  duplicateProduct: (id) => adminRequest(`/admin/products/${encodeURIComponent(id)}/duplicate`, { method: 'POST' }),
  deleteProduct: (id) => adminRequest(`/admin/products/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  updateStock: (id, payload) => adminRequest(`/admin/products/${encodeURIComponent(id)}/stock`, { method: 'PATCH', body: JSON.stringify(payload) }),
  bulkProducts: (payload) => adminRequest('/admin/products/bulk', { method: 'POST', body: JSON.stringify(payload) }),

  // Categories & Brands
  listCategories: (params) => adminRequest(`/admin/categories${qs(params)}`),
  saveCategory: (id, payload) =>
    adminRequest(id ? `/admin/categories/${encodeURIComponent(id)}` : '/admin/categories', {
      method: id ? 'PUT' : 'POST',
      body: JSON.stringify(payload),
    }),
  reorderCategories: (orders) => adminRequest('/admin/categories/reorder', { method: 'PATCH', body: JSON.stringify({ orders }) }),
  deleteCategory: (id, reassignTo = '') =>
    adminRequest(`/admin/categories/${encodeURIComponent(id)}${qs({ reassignTo })}`, { method: 'DELETE' }),

  listBrands: (params) => adminRequest(`/admin/brands${qs(params)}`),
  saveBrand: (id, payload) =>
    adminRequest(id ? `/admin/brands/${encodeURIComponent(id)}` : '/admin/brands', {
      method: id ? 'PUT' : 'POST',
      body: JSON.stringify(payload),
    }),
  deleteBrand: (id, force = false) =>
    adminRequest(`/admin/brands/${encodeURIComponent(id)}${force ? '?force=true' : ''}`, { method: 'DELETE' }),

  // Inventory
  getInventorySummary: (params) => adminRequest(`/admin/inventory/summary${qs(params)}`, {}, { rawEnvelope: true }),
  listInventoryTransactions: (params) => adminRequest(`/admin/inventory${qs(params)}`, {}, { rawEnvelope: true }),

  // Orders & Returns
  listOrders: (params) => adminRequest(`/admin/orders${qs(params)}`, {}, { rawEnvelope: true }),
  getOrderDetail: (orderId) => adminRequest(`/admin/orders/${encodeURIComponent(orderId)}`),
  updateOrderStatus: (orderId, payload) =>
    adminRequest(`/admin/orders/${encodeURIComponent(orderId)}/status`, { method: 'PATCH', body: JSON.stringify(payload) }),
  collectCodPayment: (orderId, payload = {}) =>
    adminRequest(`/admin/orders/${encodeURIComponent(orderId)}/collect-cod`, { method: 'POST', body: JSON.stringify(payload) }),
  cancelOrder: (orderId, reason) =>
    adminRequest(`/orders/${encodeURIComponent(orderId)}/cancel`, { method: 'PATCH', body: JSON.stringify({ reason }) }),
  reviewOrderReturn: (orderId, payload) =>
    adminRequest(`/admin/orders/${encodeURIComponent(orderId)}/return`, { method: 'PATCH', body: JSON.stringify(payload) }),

  // Customers
  listCustomers: (params) => adminRequest(`/admin/customers${qs(params)}`, {}, { rawEnvelope: true }),
  getCustomerDetail: (id) => adminRequest(`/admin/customers/${encodeURIComponent(id)}`),
  updateCustomerStatus: (id, status) =>
    adminRequest(`/admin/customers/${encodeURIComponent(id)}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),

  // Coupons
  listCoupons: () => adminRequest('/admin/coupons'),
  saveCoupon: (existingCode, payload) =>
    adminRequest(existingCode ? `/admin/coupons/${encodeURIComponent(existingCode)}` : '/admin/coupons', {
      method: existingCode ? 'PUT' : 'POST',
      body: JSON.stringify(payload),
    }),
  toggleCouponStatus: (code) => adminRequest(`/admin/coupons/${encodeURIComponent(code)}/status`, { method: 'PATCH' }),
  deleteCoupon: (code) => adminRequest(`/admin/coupons/${encodeURIComponent(code)}`, { method: 'DELETE' }),

  // Banners
  listBanners: () => adminRequest('/admin/banners'),
  saveBanner: (id, payload) =>
    adminRequest(id ? `/admin/banners/${encodeURIComponent(id)}` : '/admin/banners', {
      method: id ? 'PUT' : 'POST',
      body: JSON.stringify(payload),
    }),
  toggleBannerStatus: (id) => adminRequest(`/admin/banners/${encodeURIComponent(id)}/status`, { method: 'PATCH' }),
  deleteBanner: (id) => adminRequest(`/admin/banners/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  // Reviews
  listReviews: (params) => adminRequest(`/admin/reviews${qs(params)}`, {}, { rawEnvelope: true }),
  moderateReview: (id, status) =>
    adminRequest(`/admin/reviews/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  deleteReview: (id) => adminRequest(`/admin/reviews/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  // Payments & Refunds
  listPayments: (params) => adminRequest(`/admin/payments${qs(params)}`, {}, { rawEnvelope: true }),
  getOrderPayment: (orderId) => adminRequest(`/payments/${encodeURIComponent(orderId)}`),
  refundOrderPayment: (orderId, payload) =>
    adminRequest(`/payments/${encodeURIComponent(orderId)}/refund`, { method: 'POST', body: JSON.stringify(payload) }),

  // Notifications
  listNotifications: (params) => adminRequest(`/admin/notifications${qs(params)}`, {}, { rawEnvelope: true }),
  markNotificationRead: (id) => adminRequest(`/admin/notifications/${encodeURIComponent(id)}/read`, { method: 'PATCH' }),
  markAllNotificationsRead: () => adminRequest('/admin/notifications/read-all', { method: 'PATCH' }),

  // Store Settings & Delivery
  getSettings: () => adminRequest('/admin/settings'),
  updateSettings: (payload) => adminRequest('/admin/settings', { method: 'PUT', body: JSON.stringify(payload) }),

  // Admins & Activity Logs
  listAdmins: () => adminRequest('/admin/admins'),
  createAdmin: (payload) => adminRequest('/admin/admins', { method: 'POST', body: JSON.stringify(payload) }),
  updateAdmin: (id, payload) => adminRequest(`/admin/admins/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(payload) }),
  listActivityLogs: (params) => adminRequest(`/admin/activity-logs${qs(params)}`, {}, { rawEnvelope: true }),

  // Uploads
  async uploadSingle(file, type = 'product') {
    const fd = new FormData();
    fd.append('type', type);
    fd.append('image', file);
    return adminRequest('/uploads/single', { method: 'POST', body: fd });
  },
  async uploadMultiple(files, type = 'product') {
    const fd = new FormData();
    fd.append('type', type);
    files.forEach((file) => fd.append('images', file));
    return adminRequest('/uploads/multiple', { method: 'POST', body: fd });
  },
  async replaceImage(file, type = 'product', previousUrl = '') {
    const fd = new FormData();
    fd.append('type', type);
    if (previousUrl) fd.append('previousUrl', previousUrl);
    fd.append('image', file);
    return adminRequest('/uploads/replace', { method: 'POST', body: fd });
  },
  deleteImage: (url, type = 'product') =>
    adminRequest('/uploads', { method: 'DELETE', body: JSON.stringify({ type, url }) }),
  cleanupOrphanedMedia: () => adminRequest('/admin/media/cleanup-orphans', { method: 'POST' }),
};

