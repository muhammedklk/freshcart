import { API_CONFIG } from '../config/api.js';
import { apiRequest, ensureAccessToken, getAccessToken } from './apiClient.js';
import { readStorage, writeStorage } from './storage.js';

const ORDERS_KEY = 'freshcart-orders';

export const orderService = {
  listOrders() {
    return readStorage(ORDERS_KEY, []);
  },

  async fetchOrders() {
    if (API_CONFIG.useMock || !getAccessToken()) return this.listOrders();
    const orders = await apiRequest(API_CONFIG.endpoints.orders);
    if (Array.isArray(orders)) {
      writeStorage(ORDERS_KEY, orders);
      return orders;
    }
    return this.listOrders();
  },

  async fetchOrderById(id) {
    if (API_CONFIG.useMock || !getAccessToken()) {
      return this.getOrderById(id);
    }
    const order = await apiRequest(`${API_CONFIG.endpoints.orders}/${encodeURIComponent(id)}`);
    if (order) {
      const existing = this.listOrders().filter((o) => o.orderId !== order.orderId && o.id !== order.id);
      writeStorage(ORDERS_KEY, [order, ...existing]);
    }
    return order;
  },

  getOrderById(id) {
    return this.listOrders().find((order) => order.orderId === id || order.id === id) || null;
  },

  async createOrder(payload) {
    if (!API_CONFIG.useMock) {
      const token = await ensureAccessToken();
      if (!token) {
        throw new Error('Please sign in to your account before placing an order.');
      }
      const idempotencyKey =
        payload.idempotencyKey ||
        (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `idem-${Date.now()}`);
      const serverOrder = await apiRequest(API_CONFIG.endpoints.orders, {
        method: 'POST',
        headers: { 'Idempotency-Key': idempotencyKey },
        body: JSON.stringify({ ...payload, idempotencyKey }),
      });
      const next = [serverOrder, ...this.listOrders().filter((o) => o.orderId !== serverOrder.orderId)];
      writeStorage(ORDERS_KEY, next);
      return serverOrder;
    }

    const id = `FC${String(Date.now()).slice(-7)}`;
    const order = {
      id,
      orderId: id,
      date: new Date().toISOString(),
      createdAt: new Date().toISOString(),
      orderStatus: payload.payment === 'cod' ? 'preparing' : 'pending',
      status: 'Preparing your order',
      tracking: {
        courier: 'FreshCart Express Local',
        trackingNumber: `TRK-${id}`,
        timeline: [{ status: 'preparing', label: 'Preparing your order', timestamp: new Date().toISOString() }],
      },
      ...payload,
    };
    const next = [order, ...this.listOrders()];
    writeStorage(ORDERS_KEY, next);
    return order;
  },

  async cancelOrder(orderId, reason = 'Cancelled by customer') {
    if (!API_CONFIG.useMock && getAccessToken()) {
      const updated = await apiRequest(`${API_CONFIG.endpoints.orders}/${encodeURIComponent(orderId)}/cancel`, {
        method: 'PATCH',
        body: JSON.stringify({ reason }),
      });
      const next = this.listOrders().map((o) => (o.orderId === updated.orderId || o.id === updated.id ? updated : o));
      writeStorage(ORDERS_KEY, next);
      return updated;
    }
    const next = this.listOrders().map((o) =>
      o.orderId === orderId || o.id === orderId ? { ...o, orderStatus: 'cancelled', status: 'Cancelled' } : o,
    );
    writeStorage(ORDERS_KEY, next);
    return next.find((o) => o.orderId === orderId || o.id === orderId);
  },

  async requestReturn(orderId, { reason, items = [] }) {
    if (!API_CONFIG.useMock && getAccessToken()) {
      const updated = await apiRequest(`${API_CONFIG.endpoints.orders}/${encodeURIComponent(orderId)}/return`, {
        method: 'POST',
        body: JSON.stringify({ reason, items }),
      });
      const next = this.listOrders().map((o) => (o.orderId === updated.orderId || o.id === updated.id ? updated : o));
      writeStorage(ORDERS_KEY, next);
      return updated;
    }
    return this.getOrderById(orderId);
  },

  // Payment Gateway Integration
  createPaymentOrder: (orderId) =>
    apiRequest(`${API_CONFIG.endpoints.payments}/create-order`, {
      method: 'POST',
      body: JSON.stringify({ orderId }),
    }),

  verifyPayment: (payload) =>
    apiRequest(`${API_CONFIG.endpoints.payments}/verify`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  fetchPaymentHistory: () => apiRequest(`${API_CONFIG.endpoints.payments}/history`),
};
