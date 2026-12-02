import { API_CONFIG } from '../config/api.js';
import { apiRequest } from './apiClient.js';

export const DEFAULT_STORE_CONFIG = {
  storeName: 'FreshCart',
  storeLogo: '',
  supportEmail: 'support@freshcart.demo',
  supportPhone: '+91 80 4123 9000',
  currency: 'INR',
  storeAvailable: true,
  maintenanceMode: false,
  deliveryFee: 59,
  freeDeliveryThreshold: 799,
  autoDiscountThreshold: 999,
  autoDiscountAmount: 60,
  expressEtaMinutes: 45,
  minimumOrderAmount: 0,
  taxRate: 0,
  taxIncludedInPrice: true,
  serviceableCities: ['Bengaluru', 'Mumbai', 'Delhi', 'Chennai', 'Hyderabad', 'Kochi', 'Pune'],
  deliverySlots: [
    { id: 'express-45', label: 'Express 45-min', window: 'Within 45 mins', active: true },
    { id: 'morning-slot', label: 'Morning slot', window: '7:00 AM – 10:00 AM', active: true },
    { id: 'evening-slot', label: 'Evening slot', window: '5:00 PM – 8:00 PM', active: true },
  ],
};

export const deliveryService = {
  async fetchConfig() {
    if (API_CONFIG.useMock) return DEFAULT_STORE_CONFIG;
    const data = await apiRequest(`${API_CONFIG.endpoints.delivery}/settings`);
    return { ...DEFAULT_STORE_CONFIG, ...(data || {}) };
  },

  async checkServiceability({ pin = '', city = '' } = {}) {
    if (API_CONFIG.useMock) {
      return { serviceable: true, expressAvailable: true, etaMinutes: 45 };
    }
    const qs = new URLSearchParams({ pin, city }).toString();
    return apiRequest(`${API_CONFIG.endpoints.delivery}/check?${qs}`);
  },
};
