import { Brand } from '../models/Brand.js';
import { Product } from '../models/Product.js';
import { ApiError } from '../utils/ApiError.js';
import { sendSuccess } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { buildPagination, parsePagination } from '../utils/pagination.js';

export const listBrands = asyncHandler(async (_req, res) => {
  const [brandDocs, counts] = await Promise.all([
    Brand.find({ status: 'active' }).sort({ name: 1 }),
    Product.aggregate([
      { $match: { status: 'active' } },
      { $group: { _id: '$brandId', count: { $sum: 1 } } },
    ]),
  ]);

  const countMap = new Map(counts.map((c) => [c._id, c.count]));
  const data = brandDocs.map((b) => ({
    ...b.toJSON(),
    productCount: countMap.get(b.slug) || countMap.get(b.id) || 0,
  }));

  return sendSuccess(res, {
    message: 'Brands fetched successfully',
    data,
  });
});

export const getProductsByBrand = asyncHandler(async (req, res) => {
  const slug = String(req.params.slug).toLowerCase();
  const brand = await Brand.findOne({ status: 'active', $or: [{ slug }, { id: slug }] });
  if (!brand) {
    throw new ApiError(404, 'Brand not found.');
  }

  const { page, limit, skip } = parsePagination(req.query, { defaultLimit: 12, maxLimit: 100 });
  const filter = { status: 'active', brandId: brand.slug };
  const [items, total] = await Promise.all([
    Product.find(filter).sort({ featured: -1, rating: -1 }).skip(skip).limit(limit),
    Product.countDocuments(filter),
  ]);

  return sendSuccess(res, {
    message: `Products for ${brand.name} fetched successfully`,
    data: items,
    pagination: buildPagination(page, limit, total),
  });
});

