import { API_CONFIG } from '../config/api.js';
import { apiRequest } from './apiClient.js';
import { categories } from '../data/products.js';

export const categoryService = {
  async listCategories() {
    if (!API_CONFIG.useMock) {
      return apiRequest(API_CONFIG.endpoints.categories);
    }
    return [...categories].filter((c) => c.status === 'active').sort((a, b) => a.displayOrder - b.displayOrder);
  },

  async getCategoryBySlug(slug) {
    if (!API_CONFIG.useMock) {
      return apiRequest(`${API_CONFIG.endpoints.categories}/${encodeURIComponent(slug)}`);
    }
    return categories.find((c) => c.slug === slug || c.id === slug) || null;
  },
};

