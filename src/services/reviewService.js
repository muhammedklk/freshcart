import { API_CONFIG } from '../config/api.js';
import { apiRequest } from './apiClient.js';
import { seedReviews } from '../data/catalogMeta.js';
import { readStorage, writeStorage } from './storage.js';

const REVIEWS_KEY = 'freshcart-reviews';

export const reviewService = {
  listByProduct(productId) {
    if (!API_CONFIG.useMock) return [];
    const custom = readStorage(REVIEWS_KEY, {});
    return [...(custom[productId] || []), ...(seedReviews[productId] || [])];
  },

  async fetchByProduct(productId) {
    if (API_CONFIG.useMock) return this.listByProduct(productId);
    const list = await apiRequest(`${API_CONFIG.endpoints.reviews}/${encodeURIComponent(productId)}`);
    return Array.isArray(list) ? list : [];
  },

  async addReview(productId, { author, rating, comment }) {
    if (!API_CONFIG.useMock) {
      const data = await apiRequest(`${API_CONFIG.endpoints.reviews}/${encodeURIComponent(productId)}`, {
        method: 'POST',
        body: JSON.stringify({ author, rating: Number(rating) || 5, comment }),
      });
      return data?.reviews || [];
    }

    const review = {
      id: `rev-${Date.now().toString(36)}`,
      author: author.trim() || 'FreshCart Neighbour',
      rating: Number(rating) || 5,
      date: new Date().toISOString().slice(0, 10),
      comment: comment.trim(),
    };
    const all = readStorage(REVIEWS_KEY, {});
    const nextForProduct = [review, ...(all[productId] || [])];
    writeStorage(REVIEWS_KEY, { ...all, [productId]: nextForProduct });
    return [...nextForProduct, ...(seedReviews[productId] || [])];
  },
};
