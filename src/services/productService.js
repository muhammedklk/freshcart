import { API_CONFIG } from '../config/api.js';
import { apiRequest } from './apiClient.js';
import { brands, getProduct, products } from '../data/products.js';
import { banners, coupons } from '../data/catalogMeta.js';

export const productService = {
  async listProducts({
    query = '',
    category = 'all',
    brand = 'all',
    minRating = 0,
    maxPrice = null,
    availability = 'all',
    featuredOnly = false,
    sort = 'featured',
    page = 1,
    limit = API_CONFIG.catalogLimit,
  } = {}) {
    if (!API_CONFIG.useMock) {
      const params = new URLSearchParams({
        query,
        category,
        brand,
        minRating,
        availability,
        featuredOnly,
        sort,
        page,
        limit,
      });
      if (maxPrice !== null && maxPrice !== undefined && maxPrice !== '' && Number.isFinite(Number(maxPrice))) {
        params.set('maxPrice', String(maxPrice));
      }
      return apiRequest(`${API_CONFIG.endpoints.products}?${params.toString()}`);
    }

    const q = query.trim().toLowerCase();
    const numericMaxPrice = maxPrice !== null && maxPrice !== undefined && maxPrice !== '' ? Number(maxPrice) : null;
    let result = products.filter((p) => {
      if (p.status !== 'active') return false;
      if (q && !`${p.name} ${p.brand} ${p.description} ${p.category}`.toLowerCase().includes(q)) return false;
      if (category !== 'all' && p.category !== category) return false;
      if (brand !== 'all' && p.brandId !== brand) return false;
      if (numericMaxPrice !== null && Number.isFinite(numericMaxPrice) && p.price > numericMaxPrice) return false;
      if (p.rating < minRating) return false;
      if (availability === 'in-stock' && p.stock <= 8) return false;
      if (availability === 'low-stock' && (p.stock <= 0 || p.stock > 8)) return false;
      if (availability === 'available' && p.stock <= 0) return false;
      if (featuredOnly && !p.featured) return false;
      return true;
    });

    if (sort === 'price-low') result = [...result].sort((a, b) => a.price - b.price);
    else if (sort === 'price-high') result = [...result].sort((a, b) => b.price - a.price);
    else if (sort === 'alpha') result = [...result].sort((a, b) => a.name.localeCompare(b.name));
    else if (sort === 'rating') result = [...result].sort((a, b) => b.rating - a.rating);
    else if (sort === 'popular') result = [...result].sort((a, b) => b.reviews - a.reviews);
    else if (sort === 'newest') result = [...result].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    else if (sort === 'discount') result = [...result].sort((a, b) => ((b.originalPrice || b.price) - b.price) - ((a.originalPrice || a.price) - a.price));

    return result;
  },

  async listProductsPaginated(params = {}) {
    if (!API_CONFIG.useMock) {
      const qs = new URLSearchParams(params).toString();
      const envelope = await apiRequest(`${API_CONFIG.endpoints.products}?${qs}`, {}, { rawEnvelope: true });
      return { items: envelope.data || [], pagination: envelope.pagination };
    }
    const items = await this.listProducts(params);
    const page = Number(params.page || 1);
    const limit = Number(params.limit || 12);
    const slice = items.slice((page - 1) * limit, page * limit);
    return {
      items: slice,
      pagination: { page, limit, total: items.length, totalPages: Math.max(1, Math.ceil(items.length / limit)) },
    };
  },

  async getProductById(idOrSlug) {
    if (!API_CONFIG.useMock) {
      return apiRequest(`${API_CONFIG.endpoints.products}/${encodeURIComponent(idOrSlug)}`);
    }
    return getProduct(idOrSlug) || null;
  },

  async listBrands() {
    if (!API_CONFIG.useMock) {
      return apiRequest(API_CONFIG.endpoints.brands);
    }
    return brands;
  },

  async listBanners() {
    if (!API_CONFIG.useMock) {
      return apiRequest(API_CONFIG.endpoints.banners);
    }
    return banners.filter((banner) => banner.active);
  },

  async validateCoupon(code, subtotal) {
    const clean = String(code || '').trim().toUpperCase();
    if (!clean) return { valid: false, discount: 0, message: 'Enter a promo code.' };

    if (!API_CONFIG.useMock) {
      return apiRequest(`${API_CONFIG.endpoints.coupons}/validate`, {
        method: 'POST',
        body: JSON.stringify({ code: clean, subtotal }),
      });
    }

    const coupon = coupons.find((c) => c.code === clean && c.active);
    if (!coupon) return { valid: false, discount: 0, message: 'Promo code not found. Try FRESH150 or SAVE10.' };
    if (subtotal < coupon.minOrder) {
      return { valid: false, discount: 0, message: `Add ₹${coupon.minOrder - subtotal} more to use ${coupon.code}.` };
    }
    const rawDiscount = coupon.type === 'flat' ? coupon.value : Math.round((subtotal * coupon.value) / 100);
    const discount = coupon.maxDiscount ? Math.min(rawDiscount, coupon.maxDiscount) : rawDiscount;
    return { valid: true, coupon, discount, message: `${coupon.code} applied (${coupon.description}).` };
  },
};
