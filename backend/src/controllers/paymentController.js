import { Order } from '../models/Order.js';
import { PaymentTransaction } from '../models/PaymentTransaction.js';
import {
  createPaymentOrder,
  handlePaymentWebhook,
  initiatePaymentRefund,
  verifyAndCapturePayment,
} from '../services/paymentService.js';
import { ApiError } from '../utils/ApiError.js';
import { sendSuccess } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { buildPagination, parsePagination } from '../utils/pagination.js';

export const createGatewayOrder = asyncHandler(async (req, res) => {
  const { orderId } = req.body;
  const order = await Order.findOne({
    $or: [{ orderId }, { id: orderId }],
    user: req.user._id,
  });

  const data = await createPaymentOrder({ order, userId: req.user._id });
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Payment order initialized',
    data,
  });
});

export const verifyPayment = asyncHandler(async (req, res) => {
  const { orderId, providerOrderId, providerPaymentId, signature } = req.body;
  const order = await Order.findOne({
    $or: [{ orderId }, { id: orderId }],
    user: req.user._id,
  });

  const updated = await verifyAndCapturePayment({
    order,
    providerOrderId,
    providerPaymentId,
    signature,
  });

  return sendSuccess(res, {
    message: 'Payment verified and captured successfully',
    data: updated,
  });
});

export const paymentWebhook = asyncHandler(async (req, res) => {
  const signature = req.headers['x-razorpay-signature'];
  if (!signature) {
    throw new ApiError(400, 'Missing webhook signature header.');
  }

  const rawBody = req.rawBody || req.body;
  const result = await handlePaymentWebhook({
    rawBody,
    signature: String(signature),
    eventIdHeader: String(req.headers['x-razorpay-event-id'] || ''),
  });
  return sendSuccess(res, { message: 'Webhook processed', data: result });
});

export const listPaymentHistory = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query, { defaultLimit: 20, maxLimit: 100 });
  const filter = { user: req.user._id };
  const [items, total] = await Promise.all([
    PaymentTransaction.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    PaymentTransaction.countDocuments(filter),
  ]);

  return sendSuccess(res, {
    message: 'Payment history fetched successfully',
    data: items,
    pagination: buildPagination(page, limit, total),
  });
});

export const getOrderPaymentDetails = asyncHandler(async (req, res) => {
  const order = await Order.findOne({
    $or: [{ orderId: req.params.orderId }, { id: req.params.orderId }],
    ...(req.user.role === 'admin' ? {} : { user: req.user._id }),
  });
  if (!order) throw new ApiError(404, 'Order not found.');

  const transactions = await PaymentTransaction.find({ order: order._id }).sort({ createdAt: -1 });
  return sendSuccess(res, {
    message: 'Order payment details fetched successfully',
    data: {
      orderId: order.orderId,
      paymentMethod: order.paymentMethod,
      paymentStatus: order.paymentStatus,
      paymentDetails: order.paymentDetails,
      transactions,
    },
  });
});

export const refundOrderPayment = asyncHandler(async (req, res) => {
  const order = await Order.findOne({
    $or: [{ orderId: req.params.orderId }, { id: req.params.orderId }],
  });
  const result = await initiatePaymentRefund({
    order,
    amount: req.body?.amount,
    reason: req.body?.reason,
  });
  return sendSuccess(res, {
    message: 'Refund processed successfully',
    data: result,
  });
});
