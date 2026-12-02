import { Order } from '../models/Order.js';
import { cancelOrderWithRestore, placeOrderWithTransaction, requestOrderReturn } from '../services/orderService.js';
import { ApiError } from '../utils/ApiError.js';
import { sendSuccess } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { buildPagination, parsePagination } from '../utils/pagination.js';

export const createOrder = asyncHandler(async (req, res) => {
  const idempotencyKey = req.headers['idempotency-key'] ? String(req.headers['idempotency-key']).trim() : '';
  const { order, deduplicated } = await placeOrderWithTransaction({
    user: req.user,
    body: req.body,
    idempotencyKey,
  });

  return sendSuccess(res, {
    statusCode: deduplicated ? 200 : 201,
    message: deduplicated ? 'Order retrieved (idempotent replay)' : 'Order placed successfully',
    data: order,
  });
});

export const listMyOrders = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query, { defaultLimit: 20, maxLimit: 100 });
  const filter = { user: req.user._id };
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

export const getOrderById = asyncHandler(async (req, res) => {
  const ref = req.params.orderId;
  const filter = {
    $or: [{ orderId: ref }, { id: ref }],
    ...(req.user.role === 'admin' ? {} : { user: req.user._id }),
  };
  const order = await Order.findOne(filter);
  if (!order) {
    throw new ApiError(404, 'Order not found.');
  }

  return sendSuccess(res, {
    message: 'Order fetched successfully',
    data: order,
  });
});

export const cancelOrder = asyncHandler(async (req, res) => {
  const order = await cancelOrderWithRestore({
    orderId: req.params.orderId,
    user: req.user,
    reason: req.body?.reason,
  });

  return sendSuccess(res, {
    message: 'Order cancelled and inventory restored successfully',
    data: order,
  });
});

export const trackOrder = asyncHandler(async (req, res) => {
  const ref = req.params.orderId;
  const order = await Order.findOne({
    $or: [{ orderId: ref }, { id: ref }],
    ...(req.user.role === 'admin' ? {} : { user: req.user._id }),
  });
  if (!order) {
    throw new ApiError(404, 'Order not found.');
  }

  return sendSuccess(res, {
    message: 'Tracking information fetched successfully',
    data: {
      orderId: order.orderId,
      orderStatus: order.orderStatus,
      status: order.status,
      paymentStatus: order.paymentStatus,
      returnRequest: order.returnRequest,
      tracking: order.tracking,
    },
  });
});

export const submitReturnRequest = asyncHandler(async (req, res) => {
  const order = await requestOrderReturn({
    orderId: req.params.orderId,
    user: req.user,
    reason: req.body.reason,
    items: req.body.items || [],
  });
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Return request submitted successfully',
    data: order,
  });
});

