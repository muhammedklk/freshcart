import { Cart } from '../models/Cart.js';
import { Product } from '../models/Product.js';
import { buildItemKey, computeAuthoritativeCart } from '../services/cartCalculationService.js';
import { ApiError } from '../utils/ApiError.js';
import { sendSuccess } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

async function serializeCartDoc(cartDoc) {
  const computed = await computeAuthoritativeCart(cartDoc?.items || [], cartDoc?.couponCode || '');
  return {
    items: computed.items.map((item) => ({
      id: item.productId,
      productId: item.productId,
      key: item.key,
      unit: item.unit,
      quantity: item.quantity,
      price: item.price,
      originalPrice: item.originalPrice,
      lineTotal: item.lineTotal,
      product: item.product,
    })),
    couponCode: computed.appliedCoupon?.code || '',
    totals: {
      subtotal: computed.subtotal,
      itemSavings: computed.itemSavings,
      delivery: computed.delivery,
      deliveryFee: computed.deliveryFee,
      autoDiscount: computed.autoDiscount,
      couponDiscount: computed.couponDiscount,
      appliedCoupon: computed.appliedCoupon,
      discount: computed.discount,
      taxRate: computed.taxRate,
      taxAmount: computed.taxAmount,
      total: computed.total,
    },
  };
}

export const getCart = asyncHandler(async (req, res) => {
  const cart = (await Cart.findOne({ user: req.user._id })) || (await Cart.create({ user: req.user._id, items: [] }));
  const data = await serializeCartDoc(cart);
  return sendSuccess(res, { message: 'Cart fetched successfully', data });
});

export const addCartItem = asyncHandler(async (req, res) => {
  const { productId, unit, quantity } = req.body;
  const product = await Product.findOne({ status: 'active', $or: [{ id: productId }, { slug: productId }] });
  if (!product) {
    throw new ApiError(404, 'Product not found.');
  }

  const cart = (await Cart.findOne({ user: req.user._id })) || new Cart({ user: req.user._id, items: [] });
  const targetUnit = unit || product.unit;
  const key = buildItemKey(product.id, targetUnit);

  const nextItems = cart.items.map((i) => ({ ...i.toObject() }));
  const existing = nextItems.find((i) => i.key === key);
  if (existing) {
    existing.quantity = Math.min(99, existing.quantity + quantity);
  } else {
    nextItems.push({
      product: product._id,
      productId: product.id,
      key,
      unit: targetUnit,
      quantity,
      priceSnapshot: product.price,
    });
  }

  const computed = await computeAuthoritativeCart(nextItems, cart.couponCode, { validateStock: true });
  cart.items = computed.items.map((i) => ({
    product: i.productRef,
    productId: i.productId,
    key: i.key,
    unit: i.unit,
    quantity: i.quantity,
    priceSnapshot: i.price,
  }));
  await cart.save();

  const data = await serializeCartDoc(cart);
  return sendSuccess(res, { message: 'Item added to cart', data });
});

export const updateCartItem = asyncHandler(async (req, res) => {
  const targetKey = decodeURIComponent(req.params.itemKey);
  const { quantity } = req.body;
  const cart = await Cart.findOne({ user: req.user._id });
  if (!cart) {
    throw new ApiError(404, 'Cart not found.');
  }

  let nextItems = cart.items.map((i) => ({ ...i.toObject() }));
  const idx = nextItems.findIndex((i) => i.key === targetKey || i.productId === targetKey);
  if (idx === -1) {
    throw new ApiError(404, 'Cart item not found.');
  }

  if (quantity <= 0) {
    nextItems.splice(idx, 1);
  } else {
    nextItems[idx].quantity = quantity;
  }

  const computed = await computeAuthoritativeCart(nextItems, cart.couponCode, { validateStock: quantity > 0 });
  cart.items = computed.items.map((i) => ({
    product: i.productRef,
    productId: i.productId,
    key: i.key,
    unit: i.unit,
    quantity: i.quantity,
    priceSnapshot: i.price,
  }));
  if (!cart.items.length) cart.couponCode = '';
  await cart.save();

  const data = await serializeCartDoc(cart);
  return sendSuccess(res, { message: 'Cart updated successfully', data });
});

export const removeCartItem = asyncHandler(async (req, res) => {
  const targetKey = decodeURIComponent(req.params.itemKey);
  const cart = await Cart.findOne({ user: req.user._id });
  if (!cart) {
    throw new ApiError(404, 'Cart not found.');
  }

  cart.items = cart.items.filter((i) => i.key !== targetKey && i.productId !== targetKey);
  if (!cart.items.length) cart.couponCode = '';
  await cart.save();

  const data = await serializeCartDoc(cart);
  return sendSuccess(res, { message: 'Item removed from cart', data });
});

export const replaceCart = asyncHandler(async (req, res) => {
  const { items = [], couponCode = '' } = req.body;
  const computed = await computeAuthoritativeCart(items, couponCode, { validateStock: items.length > 0 });

  const cart = (await Cart.findOne({ user: req.user._id })) || new Cart({ user: req.user._id });
  cart.items = computed.items.map((i) => ({
    product: i.productRef,
    productId: i.productId,
    key: i.key,
    unit: i.unit,
    quantity: i.quantity,
    priceSnapshot: i.price,
  }));
  cart.couponCode = computed.appliedCoupon?.code || '';
  await cart.save();

  const data = await serializeCartDoc(cart);
  return sendSuccess(res, { message: 'Cart synced successfully', data });
});

export const clearCart = asyncHandler(async (req, res) => {
  const cart = (await Cart.findOne({ user: req.user._id })) || new Cart({ user: req.user._id });
  cart.items = [];
  cart.couponCode = '';
  await cart.save();

  const data = await serializeCartDoc(cart);
  return sendSuccess(res, { message: 'Cart cleared', data });
});

export const applyCartCoupon = asyncHandler(async (req, res) => {
  const code = String(req.body?.code || '').trim().toUpperCase();
  if (!code) throw new ApiError(400, 'Promo code is required.');

  const cart = (await Cart.findOne({ user: req.user._id })) || new Cart({ user: req.user._id, items: [] });
  if (!cart.items.length) {
    throw new ApiError(400, 'Add items to your cart before applying a promo code.');
  }

  const computed = await computeAuthoritativeCart(cart.items, code, { validateStock: true, userId: req.user._id });
  cart.couponCode = computed.appliedCoupon?.code || '';
  await cart.save();

  const data = await serializeCartDoc(cart);
  return sendSuccess(res, { message: `Coupon ${cart.couponCode} applied successfully`, data });
});

export const removeCartCoupon = asyncHandler(async (req, res) => {
  const cart = await Cart.findOne({ user: req.user._id });
  if (!cart) {
    return sendSuccess(res, { message: 'Cart has no active coupon', data: await serializeCartDoc(null) });
  }
  cart.couponCode = '';
  await cart.save();

  const data = await serializeCartDoc(cart);
  return sendSuccess(res, { message: 'Coupon removed from cart', data });
});

