import { API_CONFIG } from '../config/api.js';
import { apiRequest, getAccessToken } from './apiClient.js';
import { getProduct as getStaticProduct } from '../data/products.js';
import { coupons as mockCoupons } from '../data/catalogMeta.js';
import { DEFAULT_STORE_CONFIG } from './deliveryService.js';
import { readStorage, writeStorage } from './storage.js';

const CART_KEY = 'freshcart-cart';

export function itemKey(id, unit) {
  return unit ? `${id}::${unit}` : id;
}

export function hydrateCartItems(cart, getProductFn = null) {
  const resolveProduct = getProductFn || (API_CONFIG.useMock ? getStaticProduct : () => null);
  return (cart || [])
    .map((entry) => {
      const product = entry.product || resolveProduct(entry.productId || entry.id);
      if (!product) return null;
      const unit = entry.unit || product.unit;
      const matchedVariant = product.variants?.find((v) => v.unit === unit);
      const price = matchedVariant?.price ?? product.price ?? entry.price;
      const originalPrice = matchedVariant?.originalPrice ?? product.originalPrice ?? null;
      return {
        ...entry,
        id: product.id,
        key: entry.key || itemKey(product.id, unit),
        unit,
        price,
        originalPrice,
        product,
      };
    })
    .filter(Boolean);
}

export function calculateCartTotals(items, couponCode = '', { appliedCouponInfo = null, storeConfig = null } = {}) {
  const cfg = { ...DEFAULT_STORE_CONFIG, ...(storeConfig || {}) };
  const subtotal = items.reduce((sum, item) => sum + (item.price ?? item.product.price) * item.quantity, 0);
  const itemSavings = items.reduce((sum, item) => {
    const unitPrice = item.price ?? item.product.price;
    const mrp = item.originalPrice ?? item.product.originalPrice ?? unitPrice;
    return sum + Math.max(0, mrp - unitPrice) * item.quantity;
  }, 0);

  const deliveryFee = Number(cfg.deliveryFee ?? 59);
  const freeThreshold = Number(cfg.freeDeliveryThreshold ?? 799);
  const delivery = subtotal === 0 || subtotal >= freeThreshold ? 0 : deliveryFee;

  let couponDiscount = 0;
  let appliedCoupon = null;

  if (couponCode) {
    const clean = couponCode.trim().toUpperCase();
    const couponSource = !API_CONFIG.useMock
      ? (appliedCouponInfo && appliedCouponInfo.code === clean ? appliedCouponInfo : null)
      : mockCoupons.find((c) => c.code === clean && c.active);

    if (couponSource && subtotal >= Number(couponSource.minOrder || 0)) {
      const raw = couponSource.type === 'flat' ? Number(couponSource.value) : Math.round((subtotal * Number(couponSource.value)) / 100);
      couponDiscount = couponSource.maxDiscount ? Math.min(raw, Number(couponSource.maxDiscount)) : raw;
      appliedCoupon = couponSource;
    }
  }

  const autoThreshold = Number(cfg.autoDiscountThreshold ?? 999);
  const autoAmount = Number(cfg.autoDiscountAmount ?? 60);
  const autoDiscount = !appliedCoupon && subtotal >= autoThreshold ? autoAmount : 0;
  const discount = couponDiscount + autoDiscount;

  const discountedBase = Math.max(0, subtotal - discount);
  const taxRate = Number(cfg.taxRate || 0);
  const taxAmount = taxRate > 0 && !cfg.taxIncludedInPrice ? Math.round((discountedBase * taxRate) / 100) : 0;
  const total = Math.max(0, discountedBase + delivery + taxAmount);

  return {
    subtotal,
    itemSavings,
    delivery,
    deliveryFee: delivery,
    freeDeliveryThreshold: freeThreshold,
    minimumOrderAmount: Number(cfg.minimumOrderAmount || 0),
    autoDiscount,
    couponDiscount,
    appliedCoupon,
    discount,
    taxRate,
    taxAmount,
    total,
  };
}

export const cartService = {
  getCart() {
    return readStorage(CART_KEY, []);
  },
  async fetchCart() {
    if (API_CONFIG.useMock || !getAccessToken()) return this.getCart();
    const serverCart = await apiRequest(API_CONFIG.endpoints.cart);
    const items = (serverCart?.items || []).map((i) => ({
      id: i.productId || i.id,
      key: i.key,
      unit: i.unit,
      price: i.price,
      quantity: i.quantity,
      product: i.product || null,
    }));
    writeStorage(CART_KEY, items);
    return {
      items,
      couponCode: serverCart?.couponCode || '',
      totals: serverCart?.totals || null,
    };
  },
  async saveCart(cart, couponCode = '') {
    writeStorage(CART_KEY, cart);
    if (!API_CONFIG.useMock && getAccessToken()) {
      return apiRequest(API_CONFIG.endpoints.cart, {
        method: 'PUT',
        body: JSON.stringify({
          items: cart.map((i) => ({ productId: i.id, unit: i.unit, quantity: i.quantity })),
          couponCode,
        }),
      });
    }
    return cart;
  },
};
