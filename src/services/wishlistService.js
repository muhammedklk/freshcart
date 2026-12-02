import { API_CONFIG } from '../config/api.js';
import { apiRequest, getAccessToken } from './apiClient.js';
import { readStorage, writeStorage } from './storage.js';

const WISHLIST_KEY = 'freshcart-wishlist';

export const wishlistService = {
  getWishlist() {
    return readStorage(WISHLIST_KEY, []);
  },
  async fetchWishlist() {
    if (API_CONFIG.useMock || !getAccessToken()) return this.getWishlist();
    const data = await apiRequest(API_CONFIG.endpoints.wishlist);
    const ids = data?.productIds || [];
    writeStorage(WISHLIST_KEY, ids);
    return ids;
  },
  async saveWishlist(ids) {
    writeStorage(WISHLIST_KEY, ids);
    if (!API_CONFIG.useMock && getAccessToken()) {
      return apiRequest(API_CONFIG.endpoints.wishlist, { method: 'PUT', body: JSON.stringify({ items: ids }) });
    }
    return ids;
  },
};
