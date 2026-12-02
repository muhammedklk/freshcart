import { Category } from '../models/Category.js';
import { Product } from '../models/Product.js';
import { ApiError } from '../utils/ApiError.js';
import { sendSuccess } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { buildPagination, parsePagination } from '../utils/pagination.js';

export const listCategories = asyncHandler(async (_req, res) => {
  const [cats, counts] = await Promise.all([
    Category.find({ status: 'active' }).sort({ displayOrder: 1, name: 1 }),
    Product.aggregate([
      { $match: { status: 'active' } },
      { $group: { _id: '$category', count: { $sum: 1 } } },
    ]),
  ]);

  const countMap = new Map(counts.map((c) => [c._id, c.count]));
  const data = cats.map((cat) => ({
    ...cat.toJSON(),
    productCount: countMap.get(cat.slug) || countMap.get(cat.id) || 0,
  }));

  return sendSuccess(res, {
    message: 'Categories fetched successfully',
    data,
  });
});

export const getCategoryBySlug = asyncHandler(async (req, res) => {
  const slug = String(req.params.slug).toLowerCase();
  const category = await Category.findOne({ status: 'active', $or: [{ slug }, { id: slug }] });
  if (!category) {
    throw new ApiError(404, 'Category not found.');
  }
  const productCount = await Product.countDocuments({ status: 'active', category: category.slug });
  return sendSuccess(res, {
    message: 'Category fetched successfully',
    data: { ...category.toJSON(), productCount },
  });
});

export const getProductsByCategory = asyncHandler(async (req, res) => {
  const slug = String(req.params.slug).toLowerCase();
  const category = await Category.findOne({ status: 'active', $or: [{ slug }, { id: slug }] });
  if (!category) {
    throw new ApiError(404, 'Category not found.');
  }

  const { page, limit, skip } = parsePagination(req.query, { defaultLimit: 12, maxLimit: 100 });
  const filter = { status: 'active', category: category.slug };
  const [items, total] = await Promise.all([
    Product.find(filter).sort({ featured: -1, rating: -1 }).skip(skip).limit(limit),
    Product.countDocuments(filter),
  ]);

  return sendSuccess(res, {
    message: `Products for ${category.name} fetched successfully`,
    data: items,
    pagination: buildPagination(page, limit, total),
  });
});

