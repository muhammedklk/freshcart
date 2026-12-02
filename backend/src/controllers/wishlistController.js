import { Cart } from '../models/Cart.js';
import { Product } from '../models/Product.js';
import { Wishlist } from '../models/Wishlist.js';
import { buildItemKey, computeAuthoritativeCart } from '../services/cartCalculationService.js';
import { ApiError } from '../utils/ApiError.js';
import { sendSuccess } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

async function getOrCreateWishlist(userId) {
  let doc = await Wishlist.findOne({ user: userId });
  if (!doc) doc = await Wishlist.create({ user: userId, products: [], productIds: [] });
  return doc;
}

async function formatWishlist(doc) {
  const products = await Product.find({ _id: { $in: doc.products }, status: 'active' });
  return {
    productIds: products.map((p) => p.id),
    products,
  };
}

export const getWishlist = asyncHandler(async (req, res) => {
  const doc = await getOrCreateWishlist(req.user._id);
  const data = await formatWishlist(doc);
  return sendSuccess(res, { message: 'Wishlist fetched successfully', data });
});

export const addWishlistItem = asyncHandler(async (req, res) => {
  const ref = req.params.productId || req.body.productId;
  const product = await Product.findOne({ status: 'active', $or: [{ id: ref }, { slug: ref }] });
  if (!product) {
    throw new ApiError(404, 'Product not found.');
  }

  const doc = await getOrCreateWishlist(req.user._id);
  if (!doc.productIds.includes(product.id)) {
    doc.products.push(product._id);
    doc.productIds.push(product.id);
    await doc.save();
  }

  const data = await formatWishlist(doc);
  return sendSuccess(res, { message: 'Added to wishlist', data });
});

export const removeWishlistItem = asyncHandler(async (req, res) => {
  const ref = req.params.productId;
  const doc = await getOrCreateWishlist(req.user._id);
  const product = await Product.findOne({ $or: [{ id: ref }, { slug: ref }] });

  doc.productIds = doc.productIds.filter((id) => id !== ref && id !== product?.id);
  if (product) {
    doc.products = doc.products.filter((pid) => String(pid) !== String(product._id));
  }
  await doc.save();

  const data = await formatWishlist(doc);
  return sendSuccess(res, { message: 'Removed from wishlist', data });
});

export const replaceWishlist = asyncHandler(async (req, res) => {
  const { items = [] } = req.body;
  const found = await Product.find({ status: 'active', $or: [{ id: { $in: items } }, { slug: { $in: items } }] });
  const doc = await getOrCreateWishlist(req.user._id);
  doc.products = found.map((p) => p._id);
  doc.productIds = found.map((p) => p.id);
  await doc.save();

  const data = await formatWishlist(doc);
  return sendSuccess(res, { message: 'Wishlist updated', data });
});

export const clearWishlist = asyncHandler(async (req, res) => {
  const doc = await getOrCreateWishlist(req.user._id);
  doc.products = [];
  doc.productIds = [];
  await doc.save();

  return sendSuccess(res, { message: 'Wishlist cleared', data: { productIds: [], products: [] } });
});

export const moveWishlistItemToCart = asyncHandler(async (req, res) => {
  const ref = req.params.productId;
  const product = await Product.findOne({ status: 'active', $or: [{ id: ref }, { slug: ref }] });
  if (!product) {
    throw new ApiError(404, 'Product not found.');
  }

  const wishlist = await getOrCreateWishlist(req.user._id);
  wishlist.productIds = wishlist.productIds.filter((id) => id !== product.id);
  wishlist.products = wishlist.products.filter((pid) => String(pid) !== String(product._id));
  await wishlist.save();

  const cart = (await Cart.findOne({ user: req.user._id })) || new Cart({ user: req.user._id, items: [] });
  const key = buildItemKey(product.id, product.unit);
  const nextItems = cart.items.map((i) => ({ ...i.toObject() }));
  const existing = nextItems.find((i) => i.key === key);
  if (existing) {
    existing.quantity += 1;
  } else {
    nextItems.push({
      product: product._id,
      productId: product.id,
      key,
      unit: product.unit,
      quantity: 1,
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

  return sendSuccess(res, {
    message: `${product.name} moved to cart`,
    data: {
      wishlist: await formatWishlist(wishlist),
      cartItemCount: cart.items.reduce((s, i) => s + i.quantity, 0),
    },
  });
});

