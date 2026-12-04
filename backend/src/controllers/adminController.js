import bcrypt from 'bcrypt';
import mongoose from 'mongoose';
import { ActivityLog } from '../models/ActivityLog.js';
import { Address } from '../models/Address.js';
import { Banner } from '../models/Banner.js';
import { Brand } from '../models/Brand.js';
import { Category } from '../models/Category.js';
import { Coupon } from '../models/Coupon.js';
import { InventoryTransaction } from '../models/InventoryTransaction.js';
import { Notification } from '../models/Notification.js';
import { Order } from '../models/Order.js';
import { PaymentTransaction } from '../models/PaymentTransaction.js';
import { Product } from '../models/Product.js';
import { Review } from '../models/Review.js';
import { User } from '../models/User.js';
import { logAdminActivity } from '../services/activityLogService.js';
import { notifyAdminsLowStock } from '../services/notificationService.js';
import { confirmCodPaymentAdmin, recordAdminStockChange, reviewOrderReturnAdmin, updateOrderStatusAdmin } from '../services/orderService.js';
import { getStoreSettings, updateStoreSettings } from '../services/storeSettingsService.js';
import { cleanupOrphanedMedia, countImageReferences } from '../services/uploadService.js';
import { ApiError } from '../utils/ApiError.js';
import { sendSuccess } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { buildPagination, parsePagination } from '../utils/pagination.js';
import { slugify } from '../utils/slug.js';
import { recalculateProductRating } from './reviewController.js';

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const IST_OFFSET_MS = 330 * 60 * 1000;

function istDateString(date = new Date()) {
  return new Date(date.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

function parseYmdParts(dateKey) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateKey || '').trim());
  if (!match) return null;
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

function shiftDateKey(dateKey, deltaDays) {
  const parts = parseYmdParts(dateKey);
  if (!parts) return dateKey;
  const [y, m, d] = parts;
  return new Date(Date.UTC(y, m - 1, d + deltaDays)).toISOString().slice(0, 10);
}

function istStartOfDateKey(dateKey) {
  const parts = parseYmdParts(dateKey);
  if (!parts) {
    const parsed = new Date(dateKey);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  const [y, m, d] = parts;
  return new Date(Date.UTC(y, m - 1, d, 0, 0, 0, 0) - IST_OFFSET_MS);
}

function istEndOfDateKey(dateKey) {
  const parts = parseYmdParts(dateKey);
  if (!parts) {
    const parsed = new Date(dateKey);
    if (Number.isNaN(parsed.getTime())) return null;
    parsed.setHours(23, 59, 59, 999);
    return parsed;
  }
  const [y, m, d] = parts;
  return new Date(Date.UTC(y, m - 1, d, 23, 59, 59, 999) - IST_OFFSET_MS);
}

function resolveDateRange(range = '30d', fromStr = '', toStr = '') {
  const now = new Date();
  const todayKey = istDateString(now);
  const [year, month] = parseYmdParts(todayKey);
  let start = null;
  let end = null;

  switch (range) {
    case 'today':
      start = istStartOfDateKey(todayKey);
      end = now;
      break;
    case 'yesterday': {
      const yestKey = shiftDateKey(todayKey, -1);
      start = istStartOfDateKey(yestKey);
      end = istEndOfDateKey(yestKey);
      break;
    }
    case '7d':
      start = istStartOfDateKey(shiftDateKey(todayKey, -6));
      end = now;
      break;
    case '30d':
      start = istStartOfDateKey(shiftDateKey(todayKey, -29));
      end = now;
      break;
    case 'this_month': {
      const firstKey = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-01`;
      start = istStartOfDateKey(firstKey);
      end = now;
      break;
    }
    case 'last_month': {
      const lastDayPrevMonth = new Date(Date.UTC(year, month - 1, 0)).toISOString().slice(0, 10);
      const firstPrevMonth = `${lastDayPrevMonth.slice(0, 7)}-01`;
      start = istStartOfDateKey(firstPrevMonth);
      end = istEndOfDateKey(lastDayPrevMonth);
      break;
    }
    case 'custom':
      if (fromStr) start = istStartOfDateKey(fromStr);
      if (toStr) end = istEndOfDateKey(toStr);
      break;
    case 'all':
    default:
      break;
  }

  const filter = {};
  if (start && !Number.isNaN(start.getTime())) filter.$gte = start;
  if (end && !Number.isNaN(end.getTime())) filter.$lte = end;
  return Object.keys(filter).length ? { createdAt: filter } : {};
}

function buildCompleteSalesSeries(rawSeries = [], range = 'all', fromStr = '', toStr = '') {
  if (!Array.isArray(rawSeries) || rawSeries.length === 0) return [];

  const byDate = new Map();
  for (const row of rawSeries) {
    if (!row?.date) continue;
    byDate.set(row.date, {
      date: row.date,
      revenue: Number(row.revenue || 0),
      orders: Number(row.orders || 0),
    });
  }

  const todayKey = istDateString(new Date());
  const [year, month] = parseYmdParts(todayKey);
  const sortedKeys = [...byDate.keys()].sort();
  const earliestKey = sortedKeys[0];
  const latestKey = sortedKeys[sortedKeys.length - 1];

  let startKey;
  let endKey;

  switch (range) {
    case 'today':
      startKey = todayKey;
      endKey = todayKey;
      break;
    case 'yesterday': {
      const yestKey = shiftDateKey(todayKey, -1);
      startKey = yestKey;
      endKey = yestKey;
      break;
    }
    case '7d':
      startKey = shiftDateKey(todayKey, -6);
      endKey = todayKey;
      break;
    case '30d':
      startKey = shiftDateKey(todayKey, -29);
      endKey = todayKey;
      break;
    case 'this_month':
      startKey = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-01`;
      endKey = todayKey;
      break;
    case 'last_month': {
      const lastDayPrevMonth = new Date(Date.UTC(year, month - 1, 0)).toISOString().slice(0, 10);
      startKey = `${lastDayPrevMonth.slice(0, 7)}-01`;
      endKey = lastDayPrevMonth;
      break;
    }
    case 'custom': {
      const validFrom = parseYmdParts(fromStr) ? fromStr.trim() : '';
      const validTo = parseYmdParts(toStr) ? toStr.trim() : '';
      endKey = validTo || (latestKey > todayKey ? latestKey : todayKey);
      const minWindowStart = shiftDateKey(endKey, -6);
      startKey = validFrom || (earliestKey < minWindowStart ? earliestKey : minWindowStart);
      break;
    }
    case 'all':
    default: {
      endKey = latestKey > todayKey ? latestKey : todayKey;
      const defaultTailStart = shiftDateKey(endKey, -13);
      startKey = earliestKey < defaultTailStart ? earliestKey : defaultTailStart;
      break;
    }
  }

  if (startKey > endKey) {
    return sortedKeys.map((k) => byDate.get(k));
  }

  const maxSpanStart = shiftDateKey(endKey, -89);
  const effectiveFillStart = startKey < maxSpanStart ? maxSpanStart : startKey;

  const filled = [];
  for (const key of sortedKeys) {
    if (key < effectiveFillStart) {
      filled.push(byDate.get(key));
    }
  }

  let cursor = effectiveFillStart;
  let guard = 0;
  while (cursor <= endKey && guard < 95) {
    filled.push(byDate.get(cursor) || { date: cursor, revenue: 0, orders: 0 });
    cursor = shiftDateKey(cursor, 1);
    guard += 1;
  }

  return filled;
}

export const getDashboardStats = asyncHandler(async (req, res) => {
  const settings = await getStoreSettings();
  const range = req.query.range || 'all';
  const from = req.query.from || '';
  const to = req.query.to || '';
  const dateFilter = resolveDateRange(range, from, to);

  const [
    totalProducts,
    activeProducts,
    lowStockProducts,
    outOfStockProducts,
    lowStockList,
    totalCategories,
    totalBrands,
    totalCustomers,
    unreadAlerts,
    orderAgg,
    statusBreakdown,
    salesSeries,
    topProducts,
    categoryPerformance,
    recentOrders,
    recentCustomers,
  ] = await Promise.all([
    Product.countDocuments(),
    Product.countDocuments({ status: 'active' }),
    Product.countDocuments({ stock: { $gt: 0, $lte: settings.lowStockThreshold } }),
    Product.countDocuments({ stock: { $lte: 0 } }),
    Product.find({ stock: { $lte: settings.lowStockThreshold } })
      .sort({ stock: 1 })
      .limit(6)
      .select('id name sku stock availability category price image'),
    Category.countDocuments(),
    Brand.countDocuments(),
    User.countDocuments({ role: 'customer' }),
    Notification.countDocuments({ audience: 'admin', read: false }),
    Order.aggregate([
      { $match: dateFilter },
      {
        $group: {
          _id: null,
          totalOrders: { $sum: 1 },
          totalRevenue: {
            $sum: {
              $cond: [{ $not: [{ $in: ['$orderStatus', ['cancelled', 'refunded']] }] }, '$total', 0],
            },
          },
          pendingOrders: {
            $sum: {
              $cond: [{ $in: ['$orderStatus', ['pending', 'confirmed', 'processing', 'preparing', 'packed', 'shipped', 'out_for_delivery']] }, 1, 0],
            },
          },
          deliveredOrders: { $sum: { $cond: [{ $eq: ['$orderStatus', 'delivered'] }, 1, 0] } },
          cancelledOrders: { $sum: { $cond: [{ $eq: ['$orderStatus', 'cancelled'] }, 1, 0] } },
          returnedOrders: { $sum: { $cond: [{ $eq: ['$orderStatus', 'returned'] }, 1, 0] } },
        },
      },
    ]),
    Order.aggregate([
      { $match: dateFilter },
      { $group: { _id: '$orderStatus', count: { $sum: 1 }, revenue: { $sum: '$total' } } },
    ]),
    Order.aggregate([
      { $match: { ...dateFilter, orderStatus: { $nin: ['cancelled', 'refunded'] } } },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: '+05:30' } },
          revenue: { $sum: '$total' },
          orders: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
      { $project: { _id: 0, date: '$_id', revenue: 1, orders: 1 } },
    ]),
    Order.aggregate([
      { $match: { ...dateFilter, orderStatus: { $nin: ['cancelled', 'refunded'] } } },
      { $unwind: '$items' },
      {
        $group: {
          _id: '$items.productId',
          name: { $first: '$items.name' },
          image: { $first: '$items.image' },
          unitsSold: { $sum: '$items.quantity' },
          revenue: { $sum: '$items.lineTotal' },
        },
      },
      { $sort: { revenue: -1, unitsSold: -1 } },
      { $limit: 6 },
    ]),
    Order.aggregate([
      { $match: { ...dateFilter, orderStatus: { $nin: ['cancelled', 'refunded'] } } },
      { $unwind: '$items' },
      {
        $lookup: {
          from: 'products',
          localField: 'items.product',
          foreignField: '_id',
          as: 'prod',
        },
      },
      { $unwind: { path: '$prod', preserveNullAndEmptyArrays: true } },
      {
        $group: {
          _id: { $ifNull: ['$prod.category', 'general'] },
          unitsSold: { $sum: '$items.quantity' },
          revenue: { $sum: '$items.lineTotal' },
        },
      },
      { $sort: { revenue: -1 } },
    ]),
    Order.find(dateFilter).sort({ createdAt: -1 }).limit(6),
    User.find({ role: 'customer', ...dateFilter }).sort({ createdAt: -1 }).limit(5),
  ]);

  const stats = orderAgg[0] || {
    totalOrders: 0,
    totalRevenue: 0,
    pendingOrders: 0,
    deliveredOrders: 0,
    cancelledOrders: 0,
    returnedOrders: 0,
  };

  const paddedSalesSeries = buildCompleteSalesSeries(salesSeries, range, from, to);

  return sendSuccess(res, {
    message: 'Dashboard statistics fetched successfully',
    data: {
      products: {
        total: totalProducts,
        active: activeProducts,
        lowStock: lowStockProducts,
        outOfStock: outOfStockProducts,
        lowStockList,
      },
      categories: totalCategories,
      brands: totalBrands,
      customers: totalCustomers,
      unreadAlerts,
      orders: stats,
      statusBreakdown,
      salesSeries: paddedSalesSeries,
      topProducts,
      categoryPerformance,
      recentOrders,
      recentCustomers,
    },
  });
});

export const adminGetReports = asyncHandler(async (req, res) => {
  const { range = '30d', from = '', to = '', category = '', status = '' } = req.query;
  const dateFilter = resolveDateRange(range, from, to);
  const orderMatch = { ...dateFilter };
  if (status) orderMatch.orderStatus = status;

  const [salesByDay, productReport, categoryReport, customerReport, inventoryReport, couponReport] = await Promise.all([
    Order.aggregate([
      { $match: orderMatch },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: '+05:30' } },
          orders: { $sum: 1 },
          grossRevenue: { $sum: '$subtotal' },
          discounts: { $sum: '$discount' },
          deliveryFees: { $sum: '$deliveryFee' },
          netRevenue: {
            $sum: { $cond: [{ $not: [{ $in: ['$orderStatus', ['cancelled', 'refunded']] }] }, '$total', 0] },
          },
        },
      },
      { $sort: { _id: -1 } },
      { $project: { _id: 0, date: '$_id', orders: 1, grossRevenue: 1, discounts: 1, deliveryFees: 1, netRevenue: 1 } },
    ]),
    Order.aggregate([
      { $match: { ...orderMatch, orderStatus: { $nin: ['cancelled', 'refunded'] } } },
      { $unwind: '$items' },
      {
        $lookup: {
          from: 'products',
          localField: 'items.product',
          foreignField: '_id',
          as: 'prod',
        },
      },
      { $unwind: { path: '$prod', preserveNullAndEmptyArrays: true } },
      ...(category ? [{ $match: { 'prod.category': String(category).toLowerCase() } }] : []),
      {
        $group: {
          _id: '$items.productId',
          name: { $first: '$items.name' },
          sku: { $first: '$items.sku' },
          category: { $first: { $ifNull: ['$prod.category', 'general'] } },
          unitsSold: { $sum: '$items.quantity' },
          revenue: { $sum: '$items.lineTotal' },
          currentStock: { $first: { $ifNull: ['$prod.stock', 0] } },
        },
      },
      { $sort: { revenue: -1 } },
      { $project: { _id: 0, productId: '$_id', name: 1, sku: 1, category: 1, unitsSold: 1, revenue: 1, currentStock: 1 } },
    ]),
    Order.aggregate([
      { $match: { ...orderMatch, orderStatus: { $nin: ['cancelled', 'refunded'] } } },
      { $unwind: '$items' },
      {
        $lookup: {
          from: 'products',
          localField: 'items.product',
          foreignField: '_id',
          as: 'prod',
        },
      },
      { $unwind: { path: '$prod', preserveNullAndEmptyArrays: true } },
      {
        $group: {
          _id: { $ifNull: ['$prod.category', 'general'] },
          unitsSold: { $sum: '$items.quantity' },
          revenue: { $sum: '$items.lineTotal' },
          orderCount: { $addToSet: '$orderId' },
        },
      },
      { $project: { _id: 0, category: '$_id', unitsSold: 1, revenue: 1, orders: { $size: '$orderCount' } } },
      { $sort: { revenue: -1 } },
    ]),
    Order.aggregate([
      { $match: { ...orderMatch, orderStatus: { $nin: ['cancelled', 'refunded'] } } },
      {
        $group: {
          _id: '$user',
          name: { $first: '$customer.name' },
          email: { $first: '$customer.email' },
          orders: { $sum: 1 },
          totalSpent: { $sum: '$total' },
          lastOrderAt: { $max: '$createdAt' },
        },
      },
      { $sort: { totalSpent: -1 } },
      { $limit: 50 },
      { $project: { _id: 0, customerId: '$_id', name: 1, email: 1, orders: 1, totalSpent: 1, lastOrderAt: 1 } },
    ]),
    Product.find(category ? { category: String(category).toLowerCase() } : {})
      .sort({ stock: 1 })
      .select('id sku name brand category price stock availability status'),
    Order.aggregate([
      { $match: { ...orderMatch, couponCode: { $ne: '' }, orderStatus: { $nin: ['cancelled', 'refunded'] } } },
      {
        $group: {
          _id: '$couponCode',
          redemptions: { $sum: 1 },
          totalDiscountGiven: { $sum: '$couponDiscount' },
          revenueGenerated: { $sum: '$total' },
        },
      },
      { $project: { _id: 0, code: '$_id', redemptions: 1, totalDiscountGiven: 1, revenueGenerated: 1 } },
      { $sort: { redemptions: -1 } },
    ]),
  ]);

  return sendSuccess(res, {
    message: 'Analytics reports generated successfully',
    data: {
      salesByDay,
      productReport,
      categoryReport,
      customerReport,
      inventoryReport,
      couponReport,
    },
  });
});

export const adminListProducts = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query, { defaultLimit: 15, maxLimit: 100 });
  const settings = await getStoreSettings();
  const filter = {};
  if (req.query.status && req.query.status !== 'all') filter.status = req.query.status;
  if (req.query.category && req.query.category !== 'all') filter.category = req.query.category;
  if (req.query.brand && req.query.brand !== 'all') filter.brandId = req.query.brand;
  if (req.query.featured === 'true') filter.featured = true;

  if (req.query.stockFilter === 'low') {
    filter.stock = { $gt: 0, $lte: settings.lowStockThreshold };
  } else if (req.query.stockFilter === 'out') {
    filter.stock = { $lte: 0 };
  } else if (req.query.stockFilter === 'in') {
    filter.stock = { $gt: settings.lowStockThreshold };
  }

  const term = String(req.query.q || req.query.query || '').trim();
  if (term) {
    const rx = new RegExp(escapeRegex(term), 'i');
    filter.$or = [{ name: rx }, { sku: rx }, { brand: rx }, { category: rx }];
  }

  let sortStage = { updatedAt: -1 };
  if (req.query.sort === 'price-low') sortStage = { price: 1 };
  else if (req.query.sort === 'price-high') sortStage = { price: -1 };
  else if (req.query.sort === 'stock-low') sortStage = { stock: 1 };
  else if (req.query.sort === 'name') sortStage = { name: 1 };

  const [items, total] = await Promise.all([
    Product.find(filter).sort(sortStage).skip(skip).limit(limit),
    Product.countDocuments(filter),
  ]);

  return sendSuccess(res, {
    message: 'Admin products fetched successfully',
    data: items,
    pagination: buildPagination(page, limit, total),
  });
});

export const adminCreateProduct = asyncHandler(async (req, res) => {
  const body = { ...req.body };
  const slug = slugify(body.slug || body.name);
  const id = body.id || slug;
  const brandId = slugify(body.brand);
  const categorySlug = slugify(body.category);

  const [brandDoc, categoryDoc] = await Promise.all([
    Brand.findOne({ $or: [{ slug: brandId }, { id: brandId }] }),
    Category.findOne({ $or: [{ slug: categorySlug }, { id: categorySlug }] }),
  ]);

  const sku = (body.sku || `FC-${categorySlug.slice(0, 3).toUpperCase()}-${String(Date.now()).slice(-4)}`).toUpperCase();

  const product = await Product.create({
    ...body,
    id,
    slug,
    sku,
    brandId,
    brandRef: brandDoc?._id,
    category: categorySlug,
    categoryId: categorySlug,
    categoryRef: categoryDoc?._id,
    stockQuantity: body.stock ?? 25,
    variants: body.variants?.length ? body.variants : [{ label: body.unit, unit: body.unit, price: body.price, originalPrice: body.originalPrice || null }],
  });

  await recordAdminStockChange({
    product,
    previousStock: 0,
    newStock: product.stock,
    actor: req.user,
    type: 'admin_adjustment',
    reason: 'Initial product creation',
  });

  await logAdminActivity({
    admin: req.user,
    action: 'PRODUCT_CREATED',
    entity: 'Product',
    entityId: product.id,
    summary: `Created product ${product.name} (${product.sku})`,
    req,
  });

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Product created successfully',
    data: product,
  });
});

export const adminDuplicateProduct = asyncHandler(async (req, res) => {
  const source = await Product.findOne({ $or: [{ id: req.params.id }, { slug: req.params.id }] });
  if (!source) throw new ApiError(404, 'Product not found.');

  const suffix = String(Date.now()).slice(-4);
  const copyName = `${source.name} (Copy)`;
  const copySlug = `${source.slug}-copy-${suffix}`;
  const copySku = `${source.sku}-CP${suffix}`;

  const clone = await Product.create({
    ...source.toObject(),
    _id: undefined,
    createdAt: undefined,
    updatedAt: undefined,
    id: copySlug,
    slug: copySlug,
    sku: copySku,
    name: copyName,
    status: 'draft',
  });

  await logAdminActivity({
    admin: req.user,
    action: 'PRODUCT_DUPLICATED',
    entity: 'Product',
    entityId: clone.id,
    summary: `Duplicated ${source.name} -> ${copyName}`,
    req,
  });

  return sendSuccess(res, { statusCode: 201, message: 'Product duplicated cleanly', data: clone });
});

export const adminUpdateProduct = asyncHandler(async (req, res) => {
  const ref = req.params.id;
  const product = await Product.findOne({ $or: [{ id: ref }, { slug: ref }] });
  if (!product) throw new ApiError(404, 'Product not found.');

  const prevStock = product.stock;
  Object.assign(product, req.body);
  if (req.body.brand) {
    product.brandId = slugify(req.body.brand);
    const brandDoc = await Brand.findOne({ $or: [{ slug: product.brandId }, { id: product.brandId }] });
    if (brandDoc) product.brandRef = brandDoc._id;
  }
  if (req.body.category) {
    product.category = slugify(req.body.category);
    product.categoryId = product.category;
    const catDoc = await Category.findOne({ $or: [{ slug: product.category }, { id: product.category }] });
    if (catDoc) product.categoryRef = catDoc._id;
  }
  await product.save();

  if (req.body.stock !== undefined && product.stock !== prevStock) {
    await recordAdminStockChange({
      product,
      previousStock: prevStock,
      newStock: product.stock,
      actor: req.user,
      reason: 'Product edit stock adjustment',
    });
  }

  await logAdminActivity({
    admin: req.user,
    action: 'PRODUCT_UPDATED',
    entity: 'Product',
    entityId: product.id,
    summary: `Updated product ${product.name}`,
    changes: req.body,
    req,
  });

  return sendSuccess(res, { message: 'Product updated successfully', data: product });
});

export const adminDeleteProduct = asyncHandler(async (req, res) => {
  const ref = req.params.id;
  const product = await Product.findOneAndDelete({ $or: [{ id: ref }, { slug: ref }] });
  if (!product) throw new ApiError(404, 'Product not found.');
  const remainingRefs = await countImageReferences(product.image);

  await logAdminActivity({
    admin: req.user,
    action: 'PRODUCT_DELETED',
    entity: 'Product',
    entityId: product.id,
    summary: `Deleted product ${product.name} (${product.sku})`,
    req,
  });

  return sendSuccess(res, {
    message: 'Product deleted successfully',
    data: { id: product.id, imageStillReferenced: remainingRefs > 0 },
  });
});

export const adminUpdateStock = asyncHandler(async (req, res) => {
  const ref = req.params.id;
  const product = await Product.findOne({ $or: [{ id: ref }, { slug: ref }] });
  if (!product) throw new ApiError(404, 'Product not found.');

  const settings = await getStoreSettings();
  const previousStock = product.stock;
  product.stock = req.body.stock;
  product.stockQuantity = req.body.stock;
  product.availability = product.stock <= 0 ? 'Out of stock' : product.stock <= settings.lowStockThreshold ? 'Low stock' : 'In stock';
  await product.save();

  await recordAdminStockChange({
    product,
    previousStock,
    newStock: product.stock,
    actor: req.user,
    type: 'admin_adjustment',
    reason: req.body.reason || 'Manual admin stock update',
  });

  if (product.stock <= settings.lowStockThreshold) {
    await notifyAdminsLowStock([product]).catch(() => {});
  }

  await logAdminActivity({
    admin: req.user,
    action: 'STOCK_ADJUSTED',
    entity: 'Product',
    entityId: product.id,
    summary: `Stock adjusted for ${product.name}: ${previousStock} -> ${product.stock}`,
    changes: { previousStock, newStock: product.stock, reason: req.body.reason },
    req,
  });

  return sendSuccess(res, { message: 'Product stock updated successfully', data: product });
});

export const adminBulkProducts = asyncHandler(async (req, res) => {
  const { ids, action, status, stockDelta, featured } = req.body;
  const matched = await Product.find({ $or: [{ id: { $in: ids } }, { slug: { $in: ids } }] });
  if (!matched.length) {
    throw new ApiError(404, 'No matching products found for bulk operation.');
  }

  let affected = 0;
  if (action === 'update_status') {
    if (!status) throw new ApiError(400, 'Status is required for bulk update_status action.');
    const resUpdate = await Product.updateMany({ _id: { $in: matched.map((m) => m._id) } }, { $set: { status } });
    affected = resUpdate.modifiedCount;
  } else if (action === 'set_featured') {
    const flag = Boolean(featured);
    const resUpdate = await Product.updateMany({ _id: { $in: matched.map((m) => m._id) } }, { $set: { featured: flag } });
    affected = resUpdate.modifiedCount;
  } else if (action === 'adjust_stock') {
    const delta = Number(stockDelta || 0);
    for (const prod of matched) {
      const prev = prod.stock;
      const next = Math.max(0, prev + delta);
      prod.stock = next;
      prod.stockQuantity = next;
      await prod.save();
      await recordAdminStockChange({
        product: prod,
        previousStock: prev,
        newStock: next,
        actor: req.user,
        type: 'bulk_update',
        reason: `Bulk stock delta (${delta >= 0 ? `+${delta}` : delta})`,
      });
      affected += 1;
    }
  } else if (action === 'delete') {
    const resDelete = await Product.deleteMany({ _id: { $in: matched.map((m) => m._id) } });
    affected = resDelete.deletedCount;
  }

  await logAdminActivity({
    admin: req.user,
    action: `BULK_${action.toUpperCase()}`,
    entity: 'Product',
    entityId: `${affected} items`,
    summary: `Bulk ${action} on ${affected} product(s)`,
    changes: { ids, status, stockDelta, featured },
    req,
  });

  return sendSuccess(res, {
    message: `Bulk ${action} processed cleanly`,
    data: { action, requested: ids.length, affected },
  });
});

// Categories Admin
export const adminListCategories = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.status && req.query.status !== 'all') filter.status = req.query.status;
  if (req.query.q) {
    const rx = new RegExp(escapeRegex(req.query.q), 'i');
    filter.$or = [{ name: rx }, { slug: rx }, { description: rx }];
  }

  const [cats, counts] = await Promise.all([
    Category.find(filter).sort({ displayOrder: 1, name: 1 }),
    Product.aggregate([{ $group: { _id: '$category', count: { $sum: 1 } } }]),
  ]);

  const countMap = new Map(counts.map((c) => [c._id, c.count]));
  const data = cats.map((cat) => ({
    ...cat.toJSON(),
    productCount: countMap.get(cat.slug) || countMap.get(cat.id) || 0,
  }));

  return sendSuccess(res, { message: 'Categories fetched successfully', data });
});

export const adminUpsertCategory = asyncHandler(async (req, res) => {
  const slug = slugify(req.body.slug || req.body.name);
  const id = req.params.id || req.body.id || slug;
  const existing = await Category.findOne({ $or: [{ id }, { slug }] });
  const category = await Category.findOneAndUpdate(
    { $or: [{ id }, { slug }] },
    { $set: { ...req.body, id, slug } },
    { upsert: true, new: true, runValidators: true },
  );

  await logAdminActivity({
    admin: req.user,
    action: existing ? 'CATEGORY_UPDATED' : 'CATEGORY_CREATED',
    entity: 'Category',
    entityId: category.id,
    summary: `${existing ? 'Updated' : 'Created'} category ${category.name}`,
    req,
  });

  return sendSuccess(res, { statusCode: existing ? 200 : 201, message: 'Category saved successfully', data: category });
});

export const adminReorderCategories = asyncHandler(async (req, res) => {
  for (const item of req.body.orders) {
    await Category.updateOne({ $or: [{ id: item.id }, { slug: item.id }] }, { $set: { displayOrder: item.displayOrder } });
  }
  const categories = await Category.find().sort({ displayOrder: 1 });
  await logAdminActivity({
    admin: req.user,
    action: 'CATEGORIES_REORDERED',
    entity: 'Category',
    summary: `Reordered ${req.body.orders.length} categories`,
    req,
  });
  return sendSuccess(res, { message: 'Category display order updated successfully', data: categories });
});

export const adminDeleteCategory = asyncHandler(async (req, res) => {
  const category = await Category.findOne({ $or: [{ id: req.params.id }, { slug: req.params.id }] });
  if (!category) throw new ApiError(404, 'Category not found.');

  const linkedProducts = await Product.countDocuments({ category: category.slug });
  const reassignTo = String(req.query.reassignTo || req.body?.reassignTo || '').trim().toLowerCase();

  if (linkedProducts > 0) {
    if (!reassignTo || reassignTo === category.slug) {
      throw new ApiError(
        409,
        `Category "${category.name}" still contains ${linkedProducts} product(s). Select another category to reassign them before deleting.`,
      );
    }
    const targetCategory = await Category.findOne({ $or: [{ slug: reassignTo }, { id: reassignTo }] });
    if (!targetCategory) {
      throw new ApiError(404, 'Target reassignment category not found.');
    }
    await Product.updateMany(
      { category: category.slug },
      { $set: { category: targetCategory.slug, categoryId: targetCategory.slug, categoryRef: targetCategory._id } },
    );
  }

  await Category.deleteOne({ _id: category._id });

  await logAdminActivity({
    admin: req.user,
    action: 'CATEGORY_DELETED',
    entity: 'Category',
    entityId: category.id,
    summary: `Deleted category ${category.name}${linkedProducts > 0 ? ` (reassigned ${linkedProducts} products to ${reassignTo})` : ''}`,
    req,
  });

  return sendSuccess(res, {
    message: 'Category deleted successfully',
    data: { id: category.id, reassignedProducts: linkedProducts },
  });
});

// Brands Admin
export const adminListBrands = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.status && req.query.status !== 'all') filter.status = req.query.status;
  if (req.query.q) {
    const rx = new RegExp(escapeRegex(req.query.q), 'i');
    filter.$or = [{ name: rx }, { slug: rx }, { description: rx }];
  }
  const [brandDocs, counts] = await Promise.all([
    Brand.find(filter).sort({ name: 1 }),
    Product.aggregate([{ $group: { _id: '$brandId', count: { $sum: 1 } } }]),
  ]);
  const countMap = new Map(counts.map((c) => [c._id, c.count]));
  const data = brandDocs.map((b) => ({
    ...b.toJSON(),
    productCount: countMap.get(b.slug) || countMap.get(b.id) || 0,
  }));
  return sendSuccess(res, { message: 'Brands fetched successfully', data });
});

export const adminUpsertBrand = asyncHandler(async (req, res) => {
  const slug = slugify(req.body.slug || req.body.name);
  const id = req.params.id || req.body.id || slug;
  const existing = await Brand.findOne({ $or: [{ id }, { slug }] });
  const brand = await Brand.findOneAndUpdate(
    { $or: [{ id }, { slug }] },
    { $set: { ...req.body, id, slug } },
    { upsert: true, new: true, runValidators: true },
  );
  await logAdminActivity({
    admin: req.user,
    action: existing ? 'BRAND_UPDATED' : 'BRAND_CREATED',
    entity: 'Brand',
    entityId: brand.id,
    summary: `${existing ? 'Updated' : 'Created'} brand ${brand.name}`,
    req,
  });
  return sendSuccess(res, { statusCode: existing ? 200 : 201, message: 'Brand saved successfully', data: brand });
});

export const adminDeleteBrand = asyncHandler(async (req, res) => {
  const brand = await Brand.findOne({ $or: [{ id: req.params.id }, { slug: req.params.id }] });
  if (!brand) throw new ApiError(404, 'Brand not found.');
  const linkedProducts = await Product.countDocuments({ brandId: brand.slug });
  if (linkedProducts > 0 && req.query.force !== 'true') {
    throw new ApiError(409, `Brand "${brand.name}" is still assigned to ${linkedProducts} product(s).`);
  }
  await Brand.deleteOne({ _id: brand._id });
  await logAdminActivity({
    admin: req.user,
    action: 'BRAND_DELETED',
    entity: 'Brand',
    entityId: brand.id,
    summary: `Deleted brand ${brand.name}`,
    req,
  });
  return sendSuccess(res, { message: 'Brand deleted successfully', data: { id: brand.id } });
});

// Banners Admin
export const adminListBanners = asyncHandler(async (_req, res) => {
  const banners = await Banner.find().sort({ displayOrder: 1 });
  return sendSuccess(res, { message: 'Banners fetched successfully', data: banners });
});

export const adminUpsertBanner = asyncHandler(async (req, res) => {
  const id = req.params.id || req.body.id || `bnr-${slugify(req.body.title).slice(0, 24)}-${Date.now().toString(36)}`;
  const existing = await Banner.findOne({ id });
  const banner = await Banner.findOneAndUpdate(
    { id },
    { $set: { ...req.body, id, copy: req.body.description, ctaTo: req.body.link } },
    { upsert: true, new: true, runValidators: true },
  );
  await logAdminActivity({
    admin: req.user,
    action: existing ? 'BANNER_UPDATED' : 'BANNER_CREATED',
    entity: 'Banner',
    entityId: banner.id,
    summary: `${existing ? 'Updated' : 'Created'} banner "${banner.title}"`,
    req,
  });
  return sendSuccess(res, { statusCode: existing ? 200 : 201, message: 'Banner saved successfully', data: banner });
});

export const adminToggleBannerStatus = asyncHandler(async (req, res) => {
  const banner = await Banner.findOne({ id: req.params.id });
  if (!banner) throw new ApiError(404, 'Banner not found.');
  banner.active = req.body.active !== undefined ? Boolean(req.body.active) : !banner.active;
  await banner.save();
  await logAdminActivity({
    admin: req.user,
    action: 'BANNER_STATUS_CHANGED',
    entity: 'Banner',
    entityId: banner.id,
    summary: `Set banner "${banner.title}" active=${banner.active}`,
    req,
  });
  return sendSuccess(res, { message: 'Banner status updated', data: banner });
});

export const adminDeleteBanner = asyncHandler(async (req, res) => {
  const deleted = await Banner.findOneAndDelete({ id: req.params.id });
  if (!deleted) throw new ApiError(404, 'Banner not found.');
  await logAdminActivity({
    admin: req.user,
    action: 'BANNER_DELETED',
    entity: 'Banner',
    entityId: deleted.id,
    summary: `Deleted banner "${deleted.title}"`,
    req,
  });
  return sendSuccess(res, { message: 'Banner deleted successfully', data: { id: deleted.id } });
});

// Orders & Returns Admin
export const adminListOrders = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query, { defaultLimit: 20, maxLimit: 100 });
  const filter = { ...resolveDateRange(req.query.range || 'all', req.query.from, req.query.to) };
  if (req.query.status && req.query.status !== 'all') filter.orderStatus = req.query.status;
  if (req.query.paymentStatus && req.query.paymentStatus !== 'all') filter.paymentStatus = req.query.paymentStatus;
  if (req.query.q) {
    const rx = new RegExp(escapeRegex(req.query.q), 'i');
    filter.$or = [{ orderId: rx }, { 'customer.name': rx }, { 'customer.email': rx }, { 'customer.phone': rx }];
  }

  const [orders, total] = await Promise.all([
    Order.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Order.countDocuments(filter),
  ]);

  return sendSuccess(res, {
    message: 'Orders fetched successfully',
    data: orders,
    pagination: buildPagination(page, limit, total),
  });
});

export const adminGetOrderDetail = asyncHandler(async (req, res) => {
  const order = await Order.findOne({ $or: [{ orderId: req.params.orderId }, { id: req.params.orderId }] });
  if (!order) throw new ApiError(404, 'Order not found.');
  const paymentTxs = await PaymentTransaction.find({ order: order._id }).sort({ createdAt: -1 });
  return sendSuccess(res, {
    message: 'Order detail fetched successfully',
    data: { ...order.toJSON(), transactions: paymentTxs },
  });
});

export const adminUpdateOrderStatus = asyncHandler(async (req, res) => {
  const order = await updateOrderStatusAdmin({
    orderId: req.params.orderId,
    adminUser: req.user,
    ...req.body,
  });
  await logAdminActivity({
    admin: req.user,
    action: 'ORDER_STATUS_UPDATED',
    entity: 'Order',
    entityId: order.orderId,
    summary: `Updated order ${order.orderId} -> ${order.orderStatus}${req.body.codCollected && order.paymentStatus === 'paid' ? ' (COD collected)' : ''}`,
    changes: req.body,
    req,
  });
  return sendSuccess(res, { message: 'Order status updated successfully', data: order });
});

export const adminCollectCodPayment = asyncHandler(async (req, res) => {
  const order = await confirmCodPaymentAdmin({
    orderId: req.params.orderId,
    adminUser: req.user,
    note: req.body.note,
    collectedBy: req.body.collectedBy,
    markDelivered: req.body.markDelivered,
  });
  await logAdminActivity({
    admin: req.user,
    action: 'COD_PAYMENT_CONFIRMED',
    entity: 'Order',
    entityId: order.orderId,
    summary: `Confirmed ₹${order.total} COD payment collected for ${order.orderId}`,
    changes: req.body,
    req,
  });
  return sendSuccess(res, { message: 'Cash on Delivery payment confirmed', data: order });
});

export const adminReviewOrderReturn = asyncHandler(async (req, res) => {
  const order = await reviewOrderReturnAdmin({
    orderId: req.params.orderId,
    adminUser: req.user,
    decision: req.body.decision,
    adminNote: req.body.adminNote,
  });
  await logAdminActivity({
    admin: req.user,
    action: 'ORDER_RETURN_REVIEWED',
    entity: 'Order',
    entityId: order.orderId,
    summary: `Reviewed return on order ${order.orderId}: ${req.body.decision}`,
    req,
  });
  return sendSuccess(res, { message: 'Order return reviewed successfully', data: order });
});

// Customers Admin (single aggregation avoids N+1 queries)
export const adminListCustomers = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query, { defaultLimit: 20, maxLimit: 100 });
  const filter = { role: 'customer' };
  if (req.query.status && req.query.status !== 'all') filter.status = req.query.status;
  if (req.query.q) {
    const rx = new RegExp(escapeRegex(req.query.q), 'i');
    filter.$or = [{ name: rx }, { email: rx }, { phone: rx }];
  }

  const [customers, total] = await Promise.all([
    User.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    User.countDocuments(filter),
  ]);

  const customerIds = customers.map((c) => c._id);
  const spendAgg = customerIds.length
    ? await Order.aggregate([
        { $match: { user: { $in: customerIds }, orderStatus: { $nin: ['cancelled', 'refunded'] } } },
        {
          $group: {
            _id: '$user',
            totalOrders: { $sum: 1 },
            totalSpending: { $sum: '$total' },
            lastOrderAt: { $max: '$createdAt' },
          },
        },
      ])
    : [];

  const spendMap = new Map(spendAgg.map((s) => [String(s._id), s]));
  const data = customers.map((c) => {
    const metrics = spendMap.get(String(c._id)) || { totalOrders: 0, totalSpending: 0, lastOrderAt: null };
    return {
      ...c.toJSON(),
      totalOrders: metrics.totalOrders,
      totalSpending: metrics.totalSpending,
      lastOrderAt: metrics.lastOrderAt,
    };
  });

  return sendSuccess(res, {
    message: 'Customers fetched successfully',
    data,
    pagination: buildPagination(page, limit, total),
  });
});

export const adminGetCustomerDetail = asyncHandler(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    throw new ApiError(400, 'Invalid customer identifier.');
  }
  const customer = await User.findOne({ _id: req.params.id, role: 'customer' });
  if (!customer) throw new ApiError(404, 'Customer not found.');

  const [orders, addresses] = await Promise.all([
    Order.find({ user: customer._id }).sort({ createdAt: -1 }).limit(50),
    Address.find({ user: customer._id }).sort({ isDefault: -1, createdAt: -1 }),
  ]);

  const totalSpending = orders
    .filter((o) => !['cancelled', 'refunded'].includes(o.orderStatus))
    .reduce((sum, o) => sum + o.total, 0);

  return sendSuccess(res, {
    message: 'Customer detail fetched successfully',
    data: {
      customer: customer.toJSON(),
      addresses: addresses.length ? addresses : customer.addresses,
      orders,
      totalOrders: orders.length,
      totalSpending,
    },
  });
});

export const adminUpdateCustomerStatus = asyncHandler(async (req, res) => {
  const { status } = req.body;
  if (!['active', 'inactive', 'suspended'].includes(status)) {
    throw new ApiError(400, 'Invalid account status.');
  }
  const customer = await User.findOneAndUpdate(
    { _id: req.params.id, role: 'customer' },
    { $set: { status } },
    { new: true },
  );
  if (!customer) throw new ApiError(404, 'Customer not found.');

  await logAdminActivity({
    admin: req.user,
    action: 'CUSTOMER_STATUS_UPDATED',
    entity: 'User',
    entityId: String(customer._id),
    summary: `Updated customer ${customer.email} status -> ${status}`,
    req,
  });

  return sendSuccess(res, { message: 'Customer status updated successfully', data: customer });
});

// Reviews Admin
export const adminListReviews = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query, { defaultLimit: 20, maxLimit: 100 });
  const filter = {};
  if (req.query.status && req.query.status !== 'all') filter.status = req.query.status;
  if (req.query.rating && Number(req.query.rating) > 0) filter.rating = Number(req.query.rating);
  if (req.query.q) {
    const rx = new RegExp(escapeRegex(req.query.q), 'i');
    filter.$or = [{ author: rx }, { comment: rx }, { productId: rx }];
  }

  const [reviews, total] = await Promise.all([
    Review.find(filter).populate('product', 'id name image slug').sort({ createdAt: -1 }).skip(skip).limit(limit),
    Review.countDocuments(filter),
  ]);
  return sendSuccess(res, {
    message: 'Reviews fetched successfully',
    data: reviews,
    pagination: buildPagination(page, limit, total),
  });
});

export const adminModerateReview = asyncHandler(async (req, res) => {
  const { status } = req.body;
  if (!['approved', 'pending', 'rejected'].includes(status)) {
    throw new ApiError(400, 'Invalid review status.');
  }
  const review = await Review.findOneAndUpdate(
    { id: req.params.id },
    { $set: { status } },
    { new: true },
  );
  if (!review) throw new ApiError(404, 'Review not found.');
  const prod = await Product.findById(review.product);
  if (prod) await recalculateProductRating(prod);

  await logAdminActivity({
    admin: req.user,
    action: 'REVIEW_MODERATED',
    entity: 'Review',
    entityId: review.id,
    summary: `Set review ${review.id} status -> ${status}`,
    req,
  });

  return sendSuccess(res, { message: 'Review status updated', data: review });
});

export const adminDeleteReview = asyncHandler(async (req, res) => {
  const review = await Review.findOneAndDelete({ id: req.params.id });
  if (!review) throw new ApiError(404, 'Review not found.');
  const prod = await Product.findById(review.product);
  if (prod) await recalculateProductRating(prod);
  await logAdminActivity({
    admin: req.user,
    action: 'REVIEW_DELETED',
    entity: 'Review',
    entityId: review.id,
    summary: `Removed review ${review.id}`,
    req,
  });
  return sendSuccess(res, { message: 'Review deleted', data: { id: review.id } });
});

// Coupons Admin
export const adminListCoupons = asyncHandler(async (_req, res) => {
  const [coupons, usageAgg] = await Promise.all([
    Coupon.find().sort({ createdAt: -1 }),
    Order.aggregate([
      { $match: { couponCode: { $ne: '' }, orderStatus: { $nin: ['cancelled', 'refunded'] } } },
      { $group: { _id: '$couponCode', totalDiscountGiven: { $sum: '$couponDiscount' }, orderCount: { $sum: 1 } } },
    ]),
  ]);
  const statsMap = new Map(usageAgg.map((u) => [u._id, u]));
  const data = coupons.map((c) => {
    const st = statsMap.get(c.code) || { totalDiscountGiven: 0, orderCount: 0 };
    return { ...c.toJSON(), totalDiscountGiven: st.totalDiscountGiven, orderCount: st.orderCount };
  });
  return sendSuccess(res, { message: 'Coupons fetched successfully', data });
});

export const adminUpsertCoupon = asyncHandler(async (req, res) => {
  const code = String(req.params.code || req.body.code).toUpperCase();
  const existing = await Coupon.findOne({ code });
  const coupon = await Coupon.findOneAndUpdate(
    { code },
    { $set: { ...req.body, code } },
    { upsert: true, new: true, runValidators: true },
  );
  await logAdminActivity({
    admin: req.user,
    action: existing ? 'COUPON_UPDATED' : 'COUPON_CREATED',
    entity: 'Coupon',
    entityId: coupon.code,
    summary: `${existing ? 'Updated' : 'Created'} coupon ${coupon.code}`,
    req,
  });
  return sendSuccess(res, { statusCode: existing ? 200 : 201, message: 'Coupon saved successfully', data: coupon });
});

export const adminToggleCouponStatus = asyncHandler(async (req, res) => {
  const code = String(req.params.code).toUpperCase();
  const coupon = await Coupon.findOne({ code });
  if (!coupon) throw new ApiError(404, 'Coupon not found.');
  coupon.active = req.body.active !== undefined ? Boolean(req.body.active) : !coupon.active;
  await coupon.save();
  await logAdminActivity({
    admin: req.user,
    action: 'COUPON_TOGGLED',
    entity: 'Coupon',
    entityId: coupon.code,
    summary: `Set coupon ${coupon.code} active=${coupon.active}`,
    req,
  });
  return sendSuccess(res, { message: 'Coupon status updated', data: coupon });
});

export const adminDeleteCoupon = asyncHandler(async (req, res) => {
  const deleted = await Coupon.findOneAndDelete({ code: String(req.params.code).toUpperCase() });
  if (!deleted) throw new ApiError(404, 'Coupon not found.');
  await logAdminActivity({
    admin: req.user,
    action: 'COUPON_DELETED',
    entity: 'Coupon',
    entityId: deleted.code,
    summary: `Deleted coupon ${deleted.code}`,
    req,
  });
  return sendSuccess(res, { message: 'Coupon deleted successfully', data: { code: deleted.code } });
});

// Inventory Overview & Movement Ledger
export const adminInventoryOverview = asyncHandler(async (req, res) => {
  const settings = await getStoreSettings();
  const { page, limit, skip } = parsePagination(req.query, { defaultLimit: 25, maxLimit: 100 });
  const filter = {};
  if (req.query.q) {
    const rx = new RegExp(escapeRegex(req.query.q), 'i');
    filter.$or = [{ name: rx }, { sku: rx }, { brand: rx }];
  }
  if (req.query.state === 'low') filter.stock = { $gt: 0, $lte: settings.lowStockThreshold };
  else if (req.query.state === 'out') filter.stock = { $lte: 0 };
  else if (req.query.state === 'healthy') filter.stock = { $gt: settings.lowStockThreshold };

  const [items, total, agg] = await Promise.all([
    Product.find(filter).sort({ stock: 1 }).skip(skip).limit(limit),
    Product.countDocuments(filter),
    Product.aggregate([
      {
        $group: {
          _id: null,
          totalStockUnits: { $sum: '$stock' },
          lowStockCount: {
            $sum: {
              $cond: [{ $and: [{ $gt: ['$stock', 0] }, { $lte: ['$stock', settings.lowStockThreshold] }] }, 1, 0],
            },
          },
          outOfStockCount: { $sum: { $cond: [{ $lte: ['$stock', 0] }, 1, 0] } },
        },
      },
    ]),
  ]);

  const summary = agg[0] || { totalStockUnits: 0, lowStockCount: 0, outOfStockCount: 0 };
  return sendSuccess(res, {
    message: 'Inventory summary fetched successfully',
    data: { summary: { ...summary, lowStockThreshold: settings.lowStockThreshold }, items },
    pagination: buildPagination(page, limit, total),
  });
});

export const adminListInventoryTransactions = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query, { defaultLimit: 25, maxLimit: 100 });
  const filter = {};
  if (req.query.productId) filter.productId = req.query.productId;
  if (req.query.type && req.query.type !== 'all') filter.type = req.query.type;
  if (req.query.q) {
    const rx = new RegExp(escapeRegex(req.query.q), 'i');
    filter.$or = [{ productId: rx }, { sku: rx }, { orderId: rx }, { reason: rx }, { actorEmail: rx }];
  }

  const [items, total] = await Promise.all([
    InventoryTransaction.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    InventoryTransaction.countDocuments(filter),
  ]);
  return sendSuccess(res, {
    message: 'Inventory transactions fetched successfully',
    data: items,
    pagination: buildPagination(page, limit, total),
  });
});

// Payments & Notifications
export const adminListPayments = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query, { defaultLimit: 25, maxLimit: 100 });
  const filter = {};
  if (req.query.status && req.query.status !== 'all') filter.status = req.query.status;
  if (req.query.provider && req.query.provider !== 'all') filter.provider = req.query.provider;
  if (req.query.q) {
    const rx = new RegExp(escapeRegex(req.query.q), 'i');
    filter.$or = [{ orderId: rx }, { providerPaymentId: rx }, { providerOrderId: rx }];
  }
  const [items, total] = await Promise.all([
    PaymentTransaction.find(filter)
      .populate('user', 'name email phone')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    PaymentTransaction.countDocuments(filter),
  ]);
  return sendSuccess(res, {
    message: 'Payments fetched successfully',
    data: items,
    pagination: buildPagination(page, limit, total),
  });
});

export const adminListNotifications = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query, { defaultLimit: 25, maxLimit: 100 });
  const filter = {};
  if (req.query.audience && req.query.audience !== 'all') filter.audience = req.query.audience;
  if (req.query.type && req.query.type !== 'all') filter.type = req.query.type;
  if (req.query.read === 'true') filter.read = true;
  else if (req.query.read === 'false') filter.read = false;

  const [items, total, unreadCount] = await Promise.all([
    Notification.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Notification.countDocuments(filter),
    Notification.countDocuments({ audience: 'admin', read: false }),
  ]);
  return sendSuccess(res, {
    message: 'Notifications fetched successfully',
    data: { items, unreadCount },
    pagination: buildPagination(page, limit, total),
  });
});

export const adminMarkNotificationRead = asyncHandler(async (req, res) => {
  const note = await Notification.findByIdAndUpdate(
    req.params.id,
    { $set: { read: true, readAt: new Date() } },
    { new: true },
  );
  if (!note) throw new ApiError(404, 'Notification not found.');
  return sendSuccess(res, { message: 'Notification marked as read', data: note });
});

export const adminMarkAllNotificationsRead = asyncHandler(async (_req, res) => {
  await Notification.updateMany({ read: false }, { $set: { read: true, readAt: new Date() } });
  return sendSuccess(res, { message: 'All notifications marked as read', data: { ok: true } });
});

// Store Settings
export const adminGetSettings = asyncHandler(async (_req, res) => {
  const settings = await getStoreSettings();
  return sendSuccess(res, { message: 'Store settings fetched successfully', data: settings });
});

export const adminUpdateSettings = asyncHandler(async (req, res) => {
  const settings = await updateStoreSettings(req.body);
  await logAdminActivity({
    admin: req.user,
    action: 'SETTINGS_UPDATED',
    entity: 'StoreSettings',
    entityId: 'default',
    summary: 'Updated store, delivery & tax configuration',
    changes: req.body,
    req,
  });
  return sendSuccess(res, { message: 'Store settings updated successfully', data: settings });
});

export const adminCleanupOrphanedMedia = asyncHandler(async (req, res) => {
  const result = await cleanupOrphanedMedia();
  await logAdminActivity({
    admin: req.user,
    action: 'MEDIA_CLEANUP',
    entity: 'MediaAsset',
    summary: `Cleaned ${result.removedCount} orphaned media asset(s)`,
    req,
  });
  return sendSuccess(res, { message: 'Orphaned media audit completed', data: result });
});

// Admin Team & Permissions
export const adminListAdmins = asyncHandler(async (_req, res) => {
  const admins = await User.find({ role: 'admin' }).sort({ createdAt: -1 });
  return sendSuccess(res, { message: 'Admin accounts fetched successfully', data: admins });
});

export const adminCreateAdmin = asyncHandler(async (req, res) => {
  const { name, email, phone, password, permissions, status } = req.body;
  const existing = await User.findOne({ email });
  if (existing) throw new ApiError(409, 'An account with this email already exists.');

  const passwordHash = await bcrypt.hash(password, 12);
  const created = await User.create({
    name,
    email,
    phone: phone || '',
    passwordHash,
    role: 'admin',
    permissions,
    status: status || 'active',
    emailVerified: true,
  });

  await logAdminActivity({
    admin: req.user,
    action: 'ADMIN_CREATED',
    entity: 'User',
    entityId: String(created._id),
    summary: `Created admin user ${created.email} (${permissions.join(', ')})`,
    req,
  });

  return sendSuccess(res, { statusCode: 201, message: 'Admin user created successfully', data: created });
});

export const adminUpdateAdmin = asyncHandler(async (req, res) => {
  const target = await User.findOne({ _id: req.params.id, role: 'admin' });
  if (!target) throw new ApiError(404, 'Administrator not found.');

  // Security guard: never allow an admin to escalate their own permissions or deactivate themselves
  if (String(target._id) === String(req.user._id)) {
    if (req.body.permissions) {
      throw new ApiError(403, 'Administrators cannot modify or escalate their own permissions.');
    }
    if (req.body.status && req.body.status !== 'active') {
      throw new ApiError(400, 'You cannot deactivate your own active administrator account.');
    }
  }

  if (req.body.name !== undefined) target.name = req.body.name;
  if (req.body.phone !== undefined) target.phone = req.body.phone;
  if (req.body.permissions !== undefined) target.permissions = req.body.permissions;
  if (req.body.status !== undefined) target.status = req.body.status;
  await target.save();

  await logAdminActivity({
    admin: req.user,
    action: 'ADMIN_UPDATED',
    entity: 'User',
    entityId: String(target._id),
    summary: `Updated admin ${target.email}`,
    changes: req.body,
    req,
  });

  return sendSuccess(res, { message: 'Admin account updated successfully', data: target });
});

// Activity Logs
export const adminListActivityLogs = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query, { defaultLimit: 30, maxLimit: 100 });
  const filter = {};
  if (req.query.entity && req.query.entity !== 'all') filter.entity = req.query.entity;
  if (req.query.action && req.query.action !== 'all') filter.action = req.query.action;
  if (req.query.adminId) filter.admin = req.query.adminId;
  if (req.query.q) {
    const rx = new RegExp(escapeRegex(req.query.q), 'i');
    filter.$or = [{ summary: rx }, { adminEmail: rx }, { adminName: rx }, { entityId: rx }, { action: rx }];
  }

  const [items, total] = await Promise.all([
    ActivityLog.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    ActivityLog.countDocuments(filter),
  ]);

  return sendSuccess(res, {
    message: 'Activity logs fetched successfully',
    data: items,
    pagination: buildPagination(page, limit, total),
  });
});
