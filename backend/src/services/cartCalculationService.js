import { Coupon } from '../models/Coupon.js';
import { Order } from '../models/Order.js';
import { Product } from '../models/Product.js';
import { getStoreSettings } from './storeSettingsService.js';
import { ApiError } from '../utils/ApiError.js';

export function buildItemKey(productId, unit) {
  return unit ? `${productId}::${unit}` : productId;
}

export async function evaluateCoupon({ code, subtotal, userId = null, session = null }) {
  const clean = String(code || '').trim().toUpperCase();
  if (!clean) {
    return { valid: false, coupon: null, discount: 0, message: 'Enter a promo code.' };
  }

  const query = Coupon.findOne({ code: clean, active: true });
  if (session) query.session(session);
  const coupon = await query;

  if (!coupon) {
    return { valid: false, coupon: null, discount: 0, message: 'Promo code not found or inactive.' };
  }
  if (coupon.expiryDate && coupon.expiryDate.getTime() < Date.now()) {
    return { valid: false, coupon: null, discount: 0, message: `${coupon.code} has expired.` };
  }
  if (coupon.usageLimit && coupon.usedCount >= coupon.usageLimit) {
    return { valid: false, coupon: null, discount: 0, message: `${coupon.code} usage limit reached.` };
  }
  if (coupon.perCustomerLimit && userId) {
    const countQuery = Order.countDocuments({ user: userId, couponCode: coupon.code, orderStatus: { $ne: 'cancelled' } });
    if (session) countQuery.session(session);
    const usedByUser = await countQuery;
    if (usedByUser >= coupon.perCustomerLimit) {
      return { valid: false, coupon: null, discount: 0, message: `You have already used ${coupon.code} the maximum allowed times.` };
    }
  }
  if (subtotal < coupon.minOrder) {
    return {
      valid: false,
      coupon: null,
      discount: 0,
      message: `Add ₹${coupon.minOrder - subtotal} more to use ${coupon.code}.`,
    };
  }

  const rawDiscount = coupon.type === 'flat' ? coupon.value : Math.round((subtotal * coupon.value) / 100);
  const discount = coupon.maxDiscount ? Math.min(rawDiscount, coupon.maxDiscount) : rawDiscount;

  return {
    valid: true,
    coupon,
    discount,
    message: `${coupon.code} applied (${coupon.description || 'Discount applied'}).`,
  };
}

/**
 * Resolves authoritative prices, variants, stock, delivery rules, tax config, and coupon discounts from MongoDB.
 * Client-submitted prices and totals are never trusted.
 */
export async function computeAuthoritativeCart(
  rawItems = [],
  couponCode = '',
  { validateStock = false, userId = null, session = null, settings: preloadedSettings = null } = {},
) {
  const settings = preloadedSettings || (await getStoreSettings(session));
  const freeThreshold = settings?.freeDeliveryThreshold ?? 799;
  const baseDeliveryFee = settings?.deliveryFee ?? 59;
  const autoDiscThreshold = settings?.autoDiscountThreshold ?? 999;
  const autoDiscAmount = settings?.autoDiscountAmount ?? 60;
  const taxRate = settings?.taxRate ?? 0;
  const taxIncluded = settings?.taxIncludedInPrice ?? true;

  const requestedIds = [...new Set(rawItems.map((i) => String(i.productId || i.id || '').trim()).filter(Boolean))];
  if (!requestedIds.length) {
    return {
      items: [],
      subtotal: 0,
      itemSavings: 0,
      delivery: 0,
      deliveryFee: 0,
      taxRate,
      taxAmount: 0,
      autoDiscount: 0,
      couponDiscount: 0,
      appliedCoupon: null,
      discount: 0,
      total: 0,
    };
  }

  const prodQuery = Product.find({
    status: 'active',
    $or: [{ id: { $in: requestedIds } }, { slug: { $in: requestedIds } }],
  });
  if (session) prodQuery.session(session);
  const dbProducts = await prodQuery;

  const byIdentifier = new Map();
  for (const prod of dbProducts) {
    byIdentifier.set(prod.id, prod);
    byIdentifier.set(prod.slug, prod);
    byIdentifier.set(String(prod._id), prod);
  }

  const merged = new Map();
  for (const entry of rawItems) {
    const ref = String(entry.productId || entry.id || '').trim();
    const product = byIdentifier.get(ref);
    if (!product) {
      if (validateStock) throw new ApiError(400, `Product "${ref}" is unavailable or discontinued.`);
      continue;
    }

    const requestedUnit = String(entry.unit || product.unit).trim();
    const matchedVariant = product.variants?.find((v) => v.unit === requestedUnit);
    const unit = matchedVariant?.unit || product.unit;
    const price = matchedVariant?.price ?? product.price;
    const originalPrice = matchedVariant?.originalPrice ?? product.originalPrice ?? null;
    const key = buildItemKey(product.id, unit);
    const qty = Math.max(1, Number.parseInt(entry.quantity, 10) || 1);

    const existing = merged.get(key);
    if (existing) {
      existing.quantity += qty;
      existing.lineTotal = existing.price * existing.quantity;
    } else {
      merged.set(key, {
        key,
        productRef: product._id,
        product,
        productId: product.id,
        unit,
        price,
        originalPrice,
        quantity: qty,
        lineTotal: price * qty,
      });
    }
  }

  const items = Array.from(merged.values());
  if (validateStock) {
    const qtyPerProduct = new Map();
    for (const item of items) {
      const pid = String(item.product._id);
      qtyPerProduct.set(pid, (qtyPerProduct.get(pid) || 0) + item.quantity);
    }
    for (const item of items) {
      const totalRequested = qtyPerProduct.get(String(item.product._id)) || item.quantity;
      if (item.product.stock < totalRequested) {
        throw new ApiError(
          409,
          item.product.stock <= 0
            ? `${item.product.name} is currently out of stock.`
            : `Only ${item.product.stock} unit(s) left for ${item.product.name}.`,
        );
      }
    }
  }

  const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const itemSavings = items.reduce((sum, item) => {
    const mrp = item.originalPrice ?? item.price;
    return sum + Math.max(0, mrp - item.price) * item.quantity;
  }, 0);
  const delivery = subtotal === 0 || subtotal >= freeThreshold ? 0 : baseDeliveryFee;

  let couponDiscount = 0;
  let appliedCoupon = null;
  if (couponCode) {
    const couponCheck = await evaluateCoupon({ code: couponCode, subtotal, userId, session });
    if (couponCheck.valid) {
      couponDiscount = couponCheck.discount;
      appliedCoupon = couponCheck.coupon;
    } else if (validateStock) {
      throw new ApiError(400, couponCheck.message);
    }
  }

  const autoDiscount = !appliedCoupon && autoDiscAmount > 0 && subtotal >= autoDiscThreshold ? autoDiscAmount : 0;
  const discount = couponDiscount + autoDiscount;
  const taxableAmount = Math.max(0, subtotal - discount);
  const taxAmount = taxRate > 0 ? Math.round((taxableAmount * taxRate) / 100) : 0;
  const additiveTax = taxIncluded ? 0 : taxAmount;
  const total = Math.max(0, subtotal + delivery + additiveTax - discount);

  return {
    items,
    subtotal,
    itemSavings,
    delivery,
    deliveryFee: delivery,
    taxRate,
    taxAmount,
    autoDiscount,
    couponDiscount,
    appliedCoupon,
    discount,
    total,
  };
}
