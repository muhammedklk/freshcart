import mongoose from 'mongoose';
import { Product } from '../models/Product.js';
import { ApiError } from '../utils/ApiError.js';
import { sendSuccess } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { buildPagination, parsePagination } from '../utils/pagination.js';

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function resolveSortStage(sort) {
  switch (sort) {
    case 'price-low':
      return { price: 1, _id: 1 };
    case 'price-high':
      return { price: -1, _id: 1 };
    case 'alpha':
      return { name: 1 };
    case 'rating':
      return { rating: -1, reviewCount: -1 };
    case 'popular':
      return { reviewCount: -1, rating: -1 };
    case 'newest':
      return { isNew: -1, createdAt: -1 };
    case 'discount':
      return { discount: -1, rating: -1 };
    case 'featured':
    default:
      return { featured: -1, bestseller: -1, createdAt: 1 };
  }
}

export async function findProductByIdentifier(idOrSlug, { includeInactive = false } = {}) {
  const criteria = [{ id: idOrSlug }, { slug: String(idOrSlug).toLowerCase() }];
  if (mongoose.Types.ObjectId.isValid(idOrSlug)) {
    criteria.push({ _id: idOrSlug });
  }
  const filter = { $or: criteria };
  if (!includeInactive) filter.status = 'active';
  return Product.findOne(filter);
}

export const listProducts = asyncHandler(async (req, res) => {
  const {
    query: searchQuery,
    q,
    search,
    category,
    brand,
    minPrice,
    maxPrice,
    minRating,
    availability,
    featuredOnly,
    featured,
    bestseller,
    isNew,
    trending,
    sort = 'featured',
  } = req.query;

  const filter = { status: 'active' };
  const term = String(searchQuery || q || search || '').trim();
  if (term) {
    const rx = new RegExp(escapeRegex(term), 'i');
    filter.$or = [{ name: rx }, { brand: rx }, { category: rx }, { description: rx }, { sku: rx }];
  }

  if (category && category !== 'all') {
    filter.category = String(category).toLowerCase();
  }
  if (brand && brand !== 'all') {
    const cleanBrand = String(brand).toLowerCase();
    filter.$and = [...(filter.$and || []), { $or: [{ brandId: cleanBrand }, { brand: new RegExp(`^${escapeRegex(brand)}$`, 'i') }] }];
  }

  const priceFilter = {};
  if (minPrice !== undefined && minPrice !== '') priceFilter.$gte = Number(minPrice);
  if (maxPrice !== undefined && maxPrice !== '') priceFilter.$lte = Number(maxPrice);
  if (Object.keys(priceFilter).length) filter.price = priceFilter;

  if (minRating !== undefined && Number(minRating) > 0) {
    filter.rating = { $gte: Number(minRating) };
  }

  if (availability === 'in-stock') {
    filter.stock = { $gt: 8 };
  } else if (availability === 'low-stock') {
    filter.stock = { $gt: 0, $lte: 8 };
  } else if (availability === 'out-of-stock') {
    filter.stock = { $lte: 0 };
  } else if (availability === 'available') {
    filter.stock = { $gt: 0 };
  }

  if (featuredOnly === 'true' || featured === 'true') filter.featured = true;
  if (bestseller === 'true') filter.bestseller = true;
  if (isNew === 'true') filter.isNew = true;
  if (trending === 'true') filter.trending = true;

  const { page, limit, skip } = parsePagination(req.query, { defaultLimit: 12, maxLimit: 250 });
  const sortStage = resolveSortStage(sort);

  const [items, total] = await Promise.all([
    Product.find(filter).sort(sortStage).skip(skip).limit(limit),
    Product.countDocuments(filter),
  ]);

  return sendSuccess(res, {
    message: 'Products fetched successfully',
    data: items,
    pagination: buildPagination(page, limit, total),
  });
});

export const getFeaturedProducts = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query, { defaultLimit: 8, maxLimit: 50 });
  const filter = { status: 'active', featured: true };
  const [items, total] = await Promise.all([
    Product.find(filter).sort({ rating: -1 }).skip(skip).limit(limit),
    Product.countDocuments(filter),
  ]);
  return sendSuccess(res, {
    message: 'Featured products fetched successfully',
    data: items,
    pagination: buildPagination(page, limit, total),
  });
});

export const getBestsellerProducts = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query, { defaultLimit: 8, maxLimit: 50 });
  const filter = { status: 'active', bestseller: true };
  const [items, total] = await Promise.all([
    Product.find(filter).sort({ reviewCount: -1 }).skip(skip).limit(limit),
    Product.countDocuments(filter),
  ]);
  return sendSuccess(res, {
    message: 'Bestseller products fetched successfully',
    data: items,
    pagination: buildPagination(page, limit, total),
  });
});

export const getNewArrivals = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query, { defaultLimit: 8, maxLimit: 50 });
  const filter = { status: 'active', isNew: true };
  const [items, total] = await Promise.all([
    Product.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Product.countDocuments(filter),
  ]);
  return sendSuccess(res, {
    message: 'New arrivals fetched successfully',
    data: items,
    pagination: buildPagination(page, limit, total),
  });
});

export const getProductById = asyncHandler(async (req, res) => {
  const product = await findProductByIdentifier(req.params.idOrSlug);
  if (!product) {
    throw new ApiError(404, 'Product not found.');
  }
  return sendSuccess(res, {
    message: 'Product fetched successfully',
    data: product,
  });
});

export const getProductBySlug = asyncHandler(async (req, res) => {
  const product = await Product.findOne({ slug: String(req.params.slug).toLowerCase(), status: 'active' });
  if (!product) {
    throw new ApiError(404, 'Product not found.');
  }
  return sendSuccess(res, {
    message: 'Product fetched successfully',
    data: product,
  });
});

export const getRelatedProducts = asyncHandler(async (req, res) => {
  const current = await findProductByIdentifier(req.params.idOrSlug);
  if (!current) {
    throw new ApiError(404, 'Product not found.');
  }
  const limit = Math.min(20, Number.parseInt(req.query.limit, 10) || 4);
  const related = await Product.find({
    status: 'active',
    category: current.category,
    _id: { $ne: current._id },
  })
    .sort({ featured: -1, rating: -1 })
    .limit(limit);

  return sendSuccess(res, {
    message: 'Related products fetched successfully',
    data: related,
  });
});

export const getProductAvailability = asyncHandler(async (req, res) => {
  const product = await findProductByIdentifier(req.params.idOrSlug);
  if (!product) {
    throw new ApiError(404, 'Product not found.');
  }
  return sendSuccess(res, {
    message: 'Product availability fetched successfully',
    data: {
      id: product.id,
      sku: product.sku,
      stock: product.stock,
      stockQuantity: product.stockQuantity,
      availability: product.availability,
      inStock: product.stock > 0,
      variants: product.variants,
    },
  });
});

