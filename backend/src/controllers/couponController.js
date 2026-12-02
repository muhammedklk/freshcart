import { Cart } from '../models/Cart.js';
import { Coupon } from '../models/Coupon.js';
import { computeAuthoritativeCart, evaluateCoupon } from '../services/cartCalculationService.js';
import { ApiError } from '../utils/ApiError.js';
import { sendSuccess } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const listPublicCoupons = asyncHandler(async (_req, res) => {
  const now = new Date();
  const coupons = await Coupon.find({
    active: true,
    $or: [{ expiryDate: null }, { expiryDate: { $gt: now } }],
  }).sort({ createdAt: -1 });
  return sendSuccess(res, { message: 'Active coupons fetched successfully', data: coupons });
});

export const validateCoupon = asyncHandler(async (req, res) => {
  const { code, subtotal } = req.body;
  let effectiveSubtotal = subtotal;

  if (effectiveSubtotal === undefined && req.user) {
    const cart = await Cart.findOne({ user: req.user._id });
    if (cart?.items?.length) {
      const computed = await computeAuthoritativeCart(cart.items, '');
      effectiveSubtotal = computed.subtotal;
    }
  }

  const result = await evaluateCoupon({
    code,
    subtotal: Number(effectiveSubtotal || 0),
    userId: req.user?._id || null,
  });

  return sendSuccess(res, {
    message: result.message,
    data: {
      valid: result.valid,
      discount: result.discount,
      message: result.message,
      coupon: result.coupon ? result.coupon.toJSON() : null,
    },
  });
});

export const applyCoupon = asyncHandler(async (req, res) => {
  const { code } = req.body;
  const cart = await Cart.findOne({ user: req.user._id });
  if (!cart?.items?.length) {
    throw new ApiError(400, 'Cart is empty. Add items before applying a promo code.');
  }

  const pre = await computeAuthoritativeCart(cart.items, '');
  const result = await evaluateCoupon({ code, subtotal: pre.subtotal, userId: req.user._id });
  if (!result.valid) {
    throw new ApiError(400, result.message);
  }

  cart.couponCode = result.coupon.code;
  await cart.save();

  const updated = await computeAuthoritativeCart(cart.items, cart.couponCode);
  return sendSuccess(res, {
    message: result.message,
    data: {
      valid: true,
      coupon: result.coupon.toJSON(),
      discount: updated.couponDiscount,
      total: updated.total,
    },
  });
});
