import crypto from 'node:crypto';
import { Order } from '../models/Order.js';
import { Product } from '../models/Product.js';
import { Review } from '../models/Review.js';
import { findProductByIdentifier } from './productController.js';
import { ApiError } from '../utils/ApiError.js';
import { sendSuccess } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export async function recalculateProductRating(productDoc) {
  const approved = await Review.find({ product: productDoc._id, status: 'approved' });
  if (!approved.length) {
    productDoc.rating = 4.5;
    productDoc.reviewCount = 0;
    productDoc.reviews = 0;
    await productDoc.save();
    return;
  }
  const totalRating = approved.reduce((sum, r) => sum + r.rating, 0);
  const avg = Math.round((totalRating / approved.length) * 10) / 10;
  productDoc.rating = avg;
  productDoc.reviewCount = approved.length;
  productDoc.reviews = approved.length;
  await productDoc.save();
}

export const listProductReviews = asyncHandler(async (req, res) => {
  const product = await findProductByIdentifier(req.params.productId);
  if (!product) {
    throw new ApiError(404, 'Product not found.');
  }

  const reviews = await Review.find({ product: product._id, status: 'approved' }).sort({ createdAt: -1 });
  return sendSuccess(res, {
    message: 'Reviews fetched successfully',
    data: reviews,
  });
});

export const createProductReview = asyncHandler(async (req, res) => {
  const product = await findProductByIdentifier(req.params.productId);
  if (!product) {
    throw new ApiError(404, 'Product not found.');
  }

  const verifiedOrder = req.user
    ? await Order.exists({
        user: req.user._id,
        'items.product': product._id,
        orderStatus: { $ne: 'cancelled' },
      })
    : false;

  const review = await Review.create({
    id: `rev-${crypto.randomUUID().slice(0, 8)}`,
    user: req.user?._id || null,
    product: product._id,
    productId: product.id,
    author: req.user?.name || req.body.author || 'FreshCart Neighbour',
    rating: req.body.rating,
    comment: req.body.comment,
    date: new Date().toISOString().slice(0, 10),
    verifiedPurchase: Boolean(verifiedOrder),
    status: 'approved',
  });

  const allApproved = await Review.find({ product: product._id, status: 'approved' });
  if (allApproved.length > 0) {
    product.reviewCount = Math.max(product.reviewCount, allApproved.length);
    product.reviews = product.reviewCount;
    const avg = allApproved.reduce((s, r) => s + r.rating, 0) / allApproved.length;
    product.rating = Math.round(avg * 10) / 10;
    await product.save();
  }

  const list = await Review.find({ product: product._id, status: 'approved' }).sort({ createdAt: -1 });
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Review submitted successfully',
    data: {
      review,
      reviews: list,
    },
  });
});

export const updateReview = asyncHandler(async (req, res) => {
  const review = await Review.findOne({ id: req.params.reviewId });
  if (!review) throw new ApiError(404, 'Review not found.');

  const isOwner = review.user && String(review.user) === String(req.user._id);
  if (!isOwner && req.user.role !== 'admin') {
    throw new ApiError(403, 'You can only edit your own reviews.');
  }

  if (req.body.rating !== undefined) review.rating = req.body.rating;
  if (req.body.comment !== undefined) review.comment = req.body.comment;
  await review.save();

  const productDoc = await Product.findById(review.product);
  if (productDoc) await recalculateProductRating(productDoc);

  return sendSuccess(res, {
    message: 'Review updated successfully',
    data: review,
  });
});

export const deleteReview = asyncHandler(async (req, res) => {
  const review = await Review.findOne({ id: req.params.reviewId });
  if (!review) throw new ApiError(404, 'Review not found.');

  const isOwner = review.user && String(review.user) === String(req.user._id);
  if (!isOwner && req.user.role !== 'admin') {
    throw new ApiError(403, 'You can only delete your own reviews.');
  }

  await Review.deleteOne({ _id: review._id });
  const productDoc = await Product.findById(review.product);
  if (productDoc) await recalculateProductRating(productDoc);

  return sendSuccess(res, {
    message: 'Review deleted successfully',
    data: { id: review.id },
  });
});
