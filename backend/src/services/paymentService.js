import crypto from 'node:crypto';
import { env, isRazorpayConfigured } from '../config/env.js';
import { Order } from '../models/Order.js';
import { PaymentTransaction } from '../models/PaymentTransaction.js';
import { ApiError } from '../utils/ApiError.js';
import { notifyPaymentConfirmed, notifyReturnOrRefund } from './notificationService.js';

function timingSafeHexEqual(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  return crypto.timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
}

export function computeRazorpayPaymentSignature(providerOrderId, providerPaymentId, secret = env.payment.razorpayKeySecret) {
  return crypto
    .createHmac('sha256', secret)
    .update(`${providerOrderId}|${providerPaymentId}`)
    .digest('hex');
}

export function computeWebhookSignature(rawBody, secret = env.payment.razorpayWebhookSecret) {
  const payload = typeof rawBody === 'string' ? rawBody : JSON.stringify(rawBody);
  return crypto.createHmac('sha256', secret).update(payload).digest('hex');
}

export async function createPaymentOrder({ order, userId }) {
  if (!order) throw new ApiError(404, 'Order not found.');
  if (order.paymentStatus === 'paid') {
    throw new ApiError(400, 'This order has already been paid.');
  }

  if (env.payment.provider !== 'razorpay') {
    throw new ApiError(400, `Unsupported payment provider: ${env.payment.provider}`);
  }

  if (!isRazorpayConfigured()) {
    throw new ApiError(
      503,
      'Razorpay payment gateway credentials are not configured. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET.',
    );
  }

  const amountPaise = Math.round(order.total * 100);
  const authToken = Buffer.from(`${env.payment.razorpayKeyId}:${env.payment.razorpayKeySecret}`).toString('base64');

  const response = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Basic ${authToken}`,
    },
    body: JSON.stringify({
      amount: amountPaise,
      currency: 'INR',
      receipt: order.orderId,
      notes: { orderId: order.orderId, userId: String(userId) },
    }),
  });

  const gatewayPayload = await response.json();
  if (!response.ok) {
    throw new ApiError(502, gatewayPayload?.error?.description || 'Failed to create Razorpay payment order.');
  }

  const tx = await PaymentTransaction.create({
    order: order._id,
    orderId: order.orderId,
    user: userId,
    provider: 'razorpay',
    providerOrderId: gatewayPayload.id,
    amount: order.total,
    currency: 'INR',
    status: 'created',
  });

  order.paymentProvider = 'razorpay';
  order.paymentDetails.providerOrderId = gatewayPayload.id;
  await order.save();

  return {
    provider: 'razorpay',
    keyId: env.payment.razorpayKeyId,
    providerOrderId: gatewayPayload.id,
    amount: amountPaise,
    currency: 'INR',
    orderId: order.orderId,
    transactionId: String(tx._id),
  };
}

export async function verifyAndCapturePayment({ order, providerOrderId, providerPaymentId, signature }) {
  if (!order) throw new ApiError(404, 'Order not found.');
  if (!isRazorpayConfigured()) {
    throw new ApiError(
      503,
      'Razorpay key secret is required to verify payment signatures securely on the backend.',
    );
  }

  if (order.paymentDetails?.providerOrderId && order.paymentDetails.providerOrderId !== providerOrderId) {
    throw new ApiError(400, 'Payment order ID does not match the recorded order gateway reference.');
  }

  const expectedSignature = computeRazorpayPaymentSignature(providerOrderId, providerPaymentId);
  if (!timingSafeHexEqual(expectedSignature, signature)) {
    order.paymentStatus = 'failed';
    order.paymentDetails.failureReason = 'Invalid gateway HMAC signature';
    await order.save();

    await PaymentTransaction.findOneAndUpdate(
      { order: order._id, providerOrderId },
      {
        $set: {
          order: order._id,
          orderId: order.orderId,
          user: order.user,
          provider: order.paymentProvider === 'cod' ? 'razorpay' : order.paymentProvider,
          amount: order.total,
          status: 'failed',
          providerPaymentId,
          failureReason: 'Invalid gateway HMAC signature',
        },
      },
      { upsert: true },
    );
    throw new ApiError(400, 'Payment signature verification failed. Order cannot be marked as paid.');
  }

  order.paymentStatus = 'paid';
  order.orderStatus = order.orderStatus === 'pending' ? 'confirmed' : order.orderStatus;
  order.status = order.orderStatus === 'confirmed' ? 'Confirmed — preparing your order' : order.status;
  order.paymentDetails = {
    ...order.paymentDetails,
    providerOrderId,
    paymentId: providerPaymentId,
    signatureVerified: true,
    verifiedAt: new Date(),
    failureReason: '',
  };
  order.tracking.timeline.push({
    status: 'confirmed',
    label: 'Payment verified',
    note: `Verified payment ${providerPaymentId}`,
    timestamp: new Date(),
  });
  await order.save();

  await PaymentTransaction.findOneAndUpdate(
    { order: order._id, providerOrderId },
    {
      $set: {
        order: order._id,
        orderId: order.orderId,
        user: order.user,
        provider: 'razorpay',
        providerOrderId,
        providerPaymentId,
        amount: order.total,
        status: 'captured',
        signatureVerified: true,
        failureReason: '',
      },
    },
    { upsert: true, new: true },
  );

  await notifyPaymentConfirmed(order).catch(() => {});
  return order;
}

export async function handlePaymentWebhook({ rawBody, signature, eventIdHeader = '' }) {
  if (!env.payment.razorpayWebhookSecret) {
    throw new ApiError(503, 'RAZORPAY_WEBHOOK_SECRET is not configured.');
  }

  const expected = computeWebhookSignature(rawBody, env.payment.razorpayWebhookSecret);
  if (!timingSafeHexEqual(expected, signature)) {
    throw new ApiError(401, 'Invalid webhook signature.');
  }

  const event = typeof rawBody === 'string' ? JSON.parse(rawBody) : rawBody;
  const paymentEntity = event?.payload?.payment?.entity;
  const providerOrderId = paymentEntity?.order_id;
  const providerPaymentId = paymentEntity?.id;
  const eventId = eventIdHeader || `${event?.event || 'unknown'}:${providerPaymentId || providerOrderId || Date.now()}`;

  if (!providerOrderId) {
    return { ignored: true, event: event?.event };
  }

  const existingTx = await PaymentTransaction.findOne({ providerOrderId });
  if (existingTx?.processedWebhookEventIds?.includes(eventId)) {
    return { processed: true, duplicate: true, event: event.event, eventId };
  }

  const order = await Order.findOne({ 'paymentDetails.providerOrderId': providerOrderId });
  if (!order) {
    return { ignored: true, reason: 'Order not matched' };
  }

  if (event.event === 'payment.captured') {
    order.paymentStatus = 'paid';
    order.paymentDetails.paymentId = providerPaymentId;
    order.paymentDetails.signatureVerified = true;
    order.paymentDetails.verifiedAt = new Date();
    order.paymentDetails.failureReason = '';
    if (order.orderStatus === 'pending') {
      order.orderStatus = 'confirmed';
      order.status = 'Order confirmed';
    }
    await order.save();
    await notifyPaymentConfirmed(order).catch(() => {});
  } else if (event.event === 'payment.failed') {
    order.paymentStatus = 'failed';
    order.paymentDetails.failureReason = paymentEntity?.error_description || 'Gateway payment failed';
    await order.save();
  }

  await PaymentTransaction.findOneAndUpdate(
    { providerOrderId },
    {
      $set: {
        order: order._id,
        orderId: order.orderId,
        user: order.user,
        provider: 'razorpay',
        providerOrderId,
        providerPaymentId: providerPaymentId || '',
        amount: order.total,
        status: event.event === 'payment.captured' ? 'captured' : event.event === 'payment.failed' ? 'failed' : 'authorized',
        failureReason: paymentEntity?.error_description || '',
      },
      $addToSet: { processedWebhookEventIds: eventId },
      $push: { webhookEvents: { eventId, event: event.event, receivedAt: new Date() } },
    },
    { upsert: true },
  );

  return { processed: true, duplicate: false, event: event.event, orderId: order.orderId, eventId };
}

export async function initiatePaymentRefund({ order, amount, reason }) {
  if (!order) throw new ApiError(404, 'Order not found.');
  if (order.paymentStatus !== 'paid' && order.paymentStatus !== 'partially_refunded') {
    throw new ApiError(400, 'Only paid orders can be refunded.');
  }

  const refundAmount = Math.min(amount || order.total, order.total - (order.paymentDetails?.refundedAmount || 0));
  if (refundAmount <= 0) {
    throw new ApiError(400, 'Order has already been fully refunded.');
  }

  let refundId;
  let refundRecordStatus = 'processed';

  if (order.paymentProvider === 'cod') {
    refundId = `COD-REFUND-${order.orderId}-${Date.now().toString(36).toUpperCase()}`;
  } else {
    if (!isRazorpayConfigured() || !order.paymentDetails?.paymentId) {
      throw new ApiError(
        503,
        'Gateway refund requires configured Razorpay credentials and a captured provider payment ID.',
      );
    }

    const authToken = Buffer.from(`${env.payment.razorpayKeyId}:${env.payment.razorpayKeySecret}`).toString('base64');
    const response = await fetch(`https://api.razorpay.com/v1/payments/${order.paymentDetails.paymentId}/refund`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Basic ${authToken}`,
      },
      body: JSON.stringify({
        amount: Math.round(refundAmount * 100),
        notes: { reason, orderId: order.orderId },
      }),
    });
    const payload = await response.json();
    if (!response.ok) {
      throw new ApiError(502, payload?.error?.description || 'Failed to initiate gateway refund.');
    }
    refundId = payload.id;
    refundRecordStatus = payload.status || 'processed';
  }

  const totalRefunded = (order.paymentDetails?.refundedAmount || 0) + refundAmount;
  order.paymentDetails.refundId = refundId;
  order.paymentDetails.refundedAmount = totalRefunded;
  order.paymentStatus = totalRefunded >= order.total ? 'refunded' : 'partially_refunded';
  if (order.paymentStatus === 'refunded') {
    order.orderStatus = 'refunded';
    order.status = 'Refunded';
  }
  await order.save();

  await PaymentTransaction.findOneAndUpdate(
    { order: order._id },
    {
      $set: { status: order.paymentStatus },
      $push: { refunds: { refundId, amount: refundAmount, reason, status: refundRecordStatus } },
    },
  );

  await notifyReturnOrRefund(
    order,
    `Refund processed for Order #${order.orderId}`,
    `A refund of ₹${refundAmount} has been initiated for order #${order.orderId}.`,
    'refund_update',
  ).catch(() => {});

  return { refundId, amount: refundAmount, paymentStatus: order.paymentStatus };
}
