import crypto from 'node:crypto';
import { Cart } from '../models/Cart.js';
import { Coupon } from '../models/Coupon.js';
import { IdempotencyKey } from '../models/IdempotencyKey.js';
import { InventoryTransaction } from '../models/InventoryTransaction.js';
import { Order } from '../models/Order.js';
import { PaymentTransaction } from '../models/PaymentTransaction.js';
import { Product } from '../models/Product.js';
import { ApiError } from '../utils/ApiError.js';
import { runWithTransaction } from '../utils/transaction.js';
import { computeAuthoritativeCart } from './cartCalculationService.js';
import {
  notifyAdminsLowStock,
  notifyOrderCancelled,
  notifyOrderConfirmed,
  notifyOrderStatusUpdated,
  notifyPaymentConfirmed,
  notifyReturnOrRefund,
} from './notificationService.js';
import { getStoreSettings } from './storeSettingsService.js';

export const ORDER_STATUS_LABELS = {
  pending: 'Pending confirmation',
  confirmed: 'Order confirmed',
  processing: 'Processing',
  preparing: 'Preparing your order',
  packed: 'Packed & chilled',
  shipped: 'Dispatched from hub',
  out_for_delivery: 'Out for delivery',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
  returned: 'Returned',
  refunded: 'Refunded',
};

export const ALLOWED_STATUS_TRANSITIONS = {
  pending: ['confirmed', 'processing', 'preparing', 'cancelled'],
  confirmed: ['processing', 'preparing', 'packed', 'cancelled'],
  processing: ['preparing', 'packed', 'shipped', 'cancelled'],
  preparing: ['packed', 'shipped', 'out_for_delivery', 'cancelled'],
  packed: ['shipped', 'out_for_delivery', 'cancelled'],
  shipped: ['out_for_delivery', 'delivered'],
  out_for_delivery: ['delivered'],
  delivered: ['returned', 'refunded'],
  returned: ['refunded'],
  cancelled: ['refunded'],
  refunded: [],
};

function generateUniqueOrderId() {
  const digits = String(Date.now()).slice(-6);
  const rand = crypto.randomInt(100, 999);
  return `FC${digits}${rand}`;
}

function buildInventoryEntry({ product, type, quantityDelta, previousStock, newStock, orderId = '', actor = null, reason = '' }) {
  return {
    product: product._id,
    productId: product.id,
    sku: product.sku || '',
    type,
    quantityDelta,
    previousStock,
    newStock,
    orderId,
    actor: actor?._id || null,
    actorEmail: actor?.email || 'system',
    reason,
  };
}

async function createInventoryEntries(entries, session = null) {
  if (!entries.length) return;
  await InventoryTransaction.insertMany(entries, session ? { session } : {});
}

async function logInventoryChange(entry, session = null) {
  await createInventoryEntries([buildInventoryEntry(entry)], session);
}

export async function placeOrderWithTransaction({ user, body, idempotencyKey }) {
  const idemKey = idempotencyKey || body.idempotencyKey || '';

  if (idemKey) {
    const existingLock = await IdempotencyKey.findOne({ key: idemKey, user: user._id, scope: 'checkout' });
    if (existingLock?.status === 'completed' && existingLock.orderId) {
      const existingOrder = await Order.findOne({ orderId: existingLock.orderId, user: user._id });
      if (existingOrder) {
        return { order: existingOrder, deduplicated: true };
      }
    }
    if (existingLock?.status === 'in_progress') {
      throw new ApiError(409, 'This checkout request is already being processed.');
    }
    try {
      await IdempotencyKey.create({ key: idemKey, user: user._id, scope: 'checkout', status: 'in_progress' });
    } catch (err) {
      if (err?.code === 11000) {
        throw new ApiError(409, 'Duplicate concurrent checkout request detected. Please wait a moment.');
      }
      throw err;
    }
  }

  const lowStockTriggered = [];

  try {
    const order = await runWithTransaction(async (session) => {
      const settings = await getStoreSettings(session);
      if (settings.maintenanceMode || settings.storeAvailable === false) {
        throw new ApiError(503, 'Store is temporarily paused for maintenance. Checkout is unavailable right now.');
      }
      const cartQuery = Cart.findOne({ user: user._id });
      if (session) cartQuery.session(session);
      const userCart = await cartQuery;

      const sourceItems = body.items?.length ? body.items : userCart?.items || [];
      if (!sourceItems.length) {
        throw new ApiError(400, 'Your cart is empty. Add groceries before checking out.');
      }

      const requestedCoupon = body.couponCode || userCart?.couponCode || '';
      const computed = await computeAuthoritativeCart(sourceItems, requestedCoupon, {
        validateStock: true,
        userId: user._id,
        session,
        settings,
      });

      if (!computed.items.length) {
        throw new ApiError(400, 'No valid products found in your basket.');
      }

      if (settings.minimumOrderAmount > 0 && computed.subtotal < settings.minimumOrderAmount) {
        throw new ApiError(400, `Minimum order subtotal is ₹${settings.minimumOrderAmount}.`);
      }

      const qtyByProductId = new Map();
      for (const item of computed.items) {
        const key = String(item.product._id);
        const existing = qtyByProductId.get(key);
        if (existing) {
          existing.decrementBy += item.quantity;
        } else {
          qtyByProductId.set(key, { product: item.product, decrementBy: item.quantity });
        }
      }

      const orderId = generateUniqueOrderId();
      const productBulkOps = [];
      const inventoryLedgerDocs = [];

      for (const { product, decrementBy } of qtyByProductId.values()) {
        const newStock = Math.max(0, product.stock - decrementBy);
        const nextAvailability =
          newStock <= 0 ? 'Out of stock' : newStock <= settings.lowStockThreshold ? 'Low stock' : 'In stock';

        productBulkOps.push({
          updateOne: {
            filter: { _id: product._id, status: 'active', stock: { $gte: decrementBy } },
            update: {
              $inc: { stock: -decrementBy, stockQuantity: -decrementBy },
              $set: { availability: nextAvailability },
            },
          },
        });

        inventoryLedgerDocs.push(
          buildInventoryEntry({
            product,
            type: 'order_reserved',
            quantityDelta: -decrementBy,
            previousStock: product.stock,
            newStock,
            orderId,
            actor: user,
            reason: `Reserved for order ${orderId}`,
          }),
        );

        if (newStock <= settings.lowStockThreshold) {
          lowStockTriggered.push({
            id: product.id,
            sku: product.sku,
            name: product.name,
            stock: newStock,
          });
        }
      }

      if (productBulkOps.length) {
        const bulkResult = await Product.bulkWrite(productBulkOps, {
          ordered: true,
          ...(session ? { session } : {}),
        });
        if (bulkResult.matchedCount !== productBulkOps.length) {
          throw new ApiError(409, 'Insufficient stock for one or more items. Please review your basket.');
        }
        await createInventoryEntries(inventoryLedgerDocs, session);
      }

      if (computed.appliedCoupon) {
        const couponFilter = { _id: computed.appliedCoupon._id };
        if (computed.appliedCoupon.usageLimit) {
          couponFilter.usedCount = { $lt: computed.appliedCoupon.usageLimit };
        }
        const updatedCoupon = await Coupon.findOneAndUpdate(
          couponFilter,
          { $inc: { usedCount: 1 } },
          { new: true, session },
        );
        if (!updatedCoupon) {
          throw new ApiError(400, `Coupon ${computed.appliedCoupon.code} usage limit exceeded.`);
        }
      }

      const paymentMethod = body.payment || body.customer.payment || 'cod';
      const shippingAddress = {
        fullName: body.customer.name,
        phone: body.customer.phone,
        street: body.customer.address,
        city: body.customer.city,
        state: body.customer.state,
        pin: body.customer.pin,
        instructions: body.customer.instructions || '',
      };

      const initialStatus = paymentMethod === 'cod' ? 'preparing' : 'pending';
      const orderDoc = new Order({
        id: orderId,
        orderId,
        user: user._id,
        customer: {
          name: body.customer.name,
          email: body.customer.email,
          phone: body.customer.phone,
        },
        items: computed.items.map((item) => ({
          product: item.product._id,
          productId: item.product.id,
          slug: item.product.slug,
          sku: item.product.sku,
          name: item.product.name,
          image: item.product.image,
          unit: item.unit,
          quantity: item.quantity,
          price: item.price,
          originalPrice: item.originalPrice,
          lineTotal: item.lineTotal,
        })),
        shippingAddress,
        address: `${shippingAddress.street}, ${shippingAddress.city}, ${shippingAddress.state} – ${shippingAddress.pin}`,
        subtotal: computed.subtotal,
        itemSavings: computed.itemSavings,
        discount: computed.discount,
        autoDiscount: computed.autoDiscount,
        couponDiscount: computed.couponDiscount,
        couponCode: computed.appliedCoupon?.code || '',
        delivery: computed.delivery,
        deliveryFee: computed.deliveryFee,
        deliverySlot: body.deliverySlot || 'express-45',
        taxRate: computed.taxRate,
        taxAmount: computed.taxAmount,
        total: computed.total,
        payment: paymentMethod,
        paymentMethod,
        paymentProvider: paymentMethod === 'cod' ? 'cod' : 'razorpay',
        paymentStatus: 'pending',
        orderStatus: initialStatus,
        status: ORDER_STATUS_LABELS[initialStatus],
        tracking: {
          courier: 'FreshCart Express Local',
          trackingNumber: `TRK-${orderId}`,
          estimatedDelivery: new Date(Date.now() + settings.expressEtaMinutes * 60 * 1000),
          timeline: [
            {
              status: initialStatus,
              label: paymentMethod === 'cod' ? 'Order received — preparing' : 'Awaiting payment verification',
              note: 'Order recorded in FreshCart kitchen & cold room.',
              timestamp: new Date(),
            },
          ],
        },
        idempotencyKey: idemKey || undefined,
      });

      await orderDoc.save({ session });

      if (userCart) {
        userCart.items = [];
        userCart.couponCode = '';
        await userCart.save({ session });
      }

      if (idemKey) {
        await IdempotencyKey.findOneAndUpdate(
          { key: idemKey, user: user._id, scope: 'checkout' },
          { $set: { status: 'completed', orderId } },
          { session },
        );
      }

      return orderDoc;
    });

    await Promise.all([
      notifyOrderConfirmed(order).catch(() => {}),
      lowStockTriggered.length ? notifyAdminsLowStock(lowStockTriggered).catch(() => {}) : Promise.resolve(),
    ]);

    return { order, deduplicated: false };
  } catch (err) {
    if (idemKey) {
      await IdempotencyKey.deleteOne({ key: idemKey, user: user._id, scope: 'checkout', status: 'in_progress' });
    }
    throw err;
  }
}

export async function cancelOrderWithRestore({ orderId, user, reason }) {
  const order = await runWithTransaction(async (session) => {
    const settings = await getStoreSettings(session);
    const scopeFilter = {
      $or: [{ orderId }, { id: orderId }],
      ...(user.role === 'admin' ? {} : { user: user._id }),
    };

    const existing = await Order.findOne(scopeFilter).session(session);
    if (!existing) {
      throw new ApiError(404, 'Order not found.');
    }
    if (existing.orderStatus === 'cancelled') {
      throw new ApiError(400, 'Order is already cancelled.');
    }
    if (!['pending', 'confirmed', 'processing', 'preparing', 'packed'].includes(existing.orderStatus)) {
      throw new ApiError(400, `Orders with status "${existing.orderStatus}" can no longer be cancelled.`);
    }

    const found = await Order.findOneAndUpdate(
      {
        _id: existing._id,
        orderStatus: { $in: ['pending', 'confirmed', 'processing', 'preparing', 'packed'] },
        stockRestored: { $ne: true },
      },
      {
        $set: {
          orderStatus: 'cancelled',
          status: ORDER_STATUS_LABELS.cancelled,
          stockRestored: true,
        },
        $push: {
          'tracking.timeline': {
            status: 'cancelled',
            label: 'Order cancelled',
            note: reason || 'Cancelled upon request',
            timestamp: new Date(),
          },
        },
      },
      { new: true, session },
    );

    if (!found) {
      throw new ApiError(409, 'Order was already cancelled concurrently.');
    }

    const restoreQtyById = new Map();
    for (const item of found.items) {
      const k = String(item.product);
      restoreQtyById.set(k, (restoreQtyById.get(k) || 0) + item.quantity);
    }

    const prodIdsToRestore = [...restoreQtyById.keys()];
    if (prodIdsToRestore.length) {
      const prodQuery = Product.find({ _id: { $in: prodIdsToRestore } });
      if (session) prodQuery.session(session);
      const productsToRestore = await prodQuery;

      const restoreOps = [];
      const restoreLedger = [];
      for (const product of productsToRestore) {
        const qty = restoreQtyById.get(String(product._id)) || 0;
        if (qty <= 0) continue;
        const newStock = product.stock + qty;
        const nextAvailability =
          newStock <= 0 ? 'Out of stock' : newStock <= settings.lowStockThreshold ? 'Low stock' : 'In stock';

        restoreOps.push({
          updateOne: {
            filter: { _id: product._id },
            update: {
              $inc: { stock: qty, stockQuantity: qty },
              $set: { availability: nextAvailability },
            },
          },
        });
        restoreLedger.push(
          buildInventoryEntry({
            product,
            type: 'order_cancelled',
            quantityDelta: qty,
            previousStock: product.stock,
            newStock,
            orderId: found.orderId,
            actor: user,
            reason: reason || `Cancelled order ${found.orderId}`,
          }),
        );
      }

      if (restoreOps.length) {
        await Product.bulkWrite(restoreOps, { ordered: false, ...(session ? { session } : {}) });
        await createInventoryEntries(restoreLedger, session);
      }
    }

    if (found.couponCode) {
      await Coupon.findOneAndUpdate(
        { code: found.couponCode, usedCount: { $gt: 0 } },
        { $inc: { usedCount: -1 } },
        { session },
      );
    }

    return found;
  });

  await notifyOrderCancelled(order).catch(() => {});
  return order;
}

function buildCodTimelineNote({ collectedBy = '', note = '', adminUser = null } = {}) {
  const collector = collectedBy || adminUser?.name || 'Delivery / Admin';
  const base = note?.trim() || 'Cash on Delivery payment received';
  return `${base} (Confirmed by ${collector})`;
}

async function upsertCodTransaction(order, session = null) {
  const providerOrderId = order.paymentDetails?.providerOrderId || `COD-ORD-${order.orderId}`;
  const providerPaymentId = order.paymentDetails?.paymentId || `COD-${order.orderId}`;
  await PaymentTransaction.findOneAndUpdate(
    { order: order._id },
    {
      $set: {
        order: order._id,
        orderId: order.orderId,
        user: order.user,
        provider: 'cod',
        providerOrderId,
        providerPaymentId,
        amount: order.total,
        currency: 'INR',
        status: 'captured',
        signatureVerified: true,
        failureReason: '',
      },
    },
    { upsert: true, new: true, ...(session ? { session } : {}) },
  );
}

export async function confirmCodPaymentAdmin({
  orderId,
  note = '',
  collectedBy = '',
  markDelivered = false,
  adminUser = null,
}) {
  let deliveryStatusChanged = false;
  const order = await runWithTransaction(async (session) => {
    const existing = await Order.findOne({ $or: [{ orderId }, { id: orderId }] }).session(session);
    if (!existing) throw new ApiError(404, 'Order not found.');
    if (existing.paymentMethod !== 'cod') {
      throw new ApiError(400, `Order ${existing.orderId} is not a Cash on Delivery order.`);
    }
    if (['cancelled', 'refunded'].includes(existing.orderStatus)) {
      throw new ApiError(400, `Cannot collect COD payment on a ${existing.orderStatus} order.`);
    }
    if (existing.paymentStatus === 'paid') {
      throw new ApiError(409, 'Cash on Delivery payment has already been marked as paid.');
    }

    const timelineNote = buildCodTimelineNote({ collectedBy, note, adminUser });
    const setFields = {
      paymentStatus: 'paid',
      'paymentDetails.providerOrderId': existing.paymentDetails?.providerOrderId || `COD-ORD-${existing.orderId}`,
      'paymentDetails.paymentId': `COD-${existing.orderId}`,
      'paymentDetails.signatureVerified': true,
      'paymentDetails.verifiedAt': new Date(),
      'paymentDetails.failureReason': '',
    };

    const timelineEntries = [
      {
        status: 'cod_paid',
        label: 'Cash on Delivery collected',
        note: timelineNote,
        timestamp: new Date(),
      },
    ];

    if (markDelivered && existing.orderStatus !== 'delivered') {
      const allowed = ALLOWED_STATUS_TRANSITIONS[existing.orderStatus] || [];
      if (!allowed.includes('delivered')) {
        throw new ApiError(400, `Order cannot transition directly from "${existing.orderStatus}" to "delivered".`);
      }
      setFields.orderStatus = 'delivered';
      setFields.status = ORDER_STATUS_LABELS.delivered;
      deliveryStatusChanged = true;
      timelineEntries.push({
        status: 'delivered',
        label: ORDER_STATUS_LABELS.delivered,
        note: 'Delivered with cash payment collected',
        timestamp: new Date(),
      });
    }

    const updated = await Order.findOneAndUpdate(
      {
        _id: existing._id,
        paymentMethod: 'cod',
        paymentStatus: { $ne: 'paid' },
        orderStatus: { $nin: ['cancelled', 'refunded'] },
      },
      {
        $set: setFields,
        $push: { 'tracking.timeline': { $each: timelineEntries } },
      },
      { new: true, session },
    );

    if (!updated) {
      throw new ApiError(409, 'COD payment was already updated concurrently.');
    }

    await upsertCodTransaction(updated, session);
    return updated;
  });

  await notifyPaymentConfirmed(order).catch(() => {});
  if (deliveryStatusChanged) {
    await notifyOrderStatusUpdated(order).catch(() => {});
  }
  return order;
}

export async function updateOrderStatusAdmin({
  orderId,
  orderStatus,
  note,
  courier,
  trackingNumber,
  codCollected = false,
  codNote = '',
  adminUser = null,
}) {
  let paymentNewlyConfirmed = false;
  const order = await runWithTransaction(async (session) => {
    const found = await Order.findOne({ $or: [{ orderId }, { id: orderId }] }).session(session);
    if (!found) {
      throw new ApiError(404, 'Order not found.');
    }

    if (found.orderStatus !== orderStatus) {
      const allowed = ALLOWED_STATUS_TRANSITIONS[found.orderStatus] || [];
      if (!allowed.includes(orderStatus)) {
        throw new ApiError(
          400,
          `Invalid order status transition from "${found.orderStatus}" to "${orderStatus}".`,
        );
      }
    }

    found.orderStatus = orderStatus;
    found.status = ORDER_STATUS_LABELS[orderStatus] || orderStatus;
    if (courier) found.tracking.courier = courier;
    if (trackingNumber) found.tracking.trackingNumber = trackingNumber;
    found.tracking.timeline.push({
      status: orderStatus,
      label: ORDER_STATUS_LABELS[orderStatus] || orderStatus,
      note: note || '',
      timestamp: new Date(),
    });

    if (codCollected && found.paymentMethod === 'cod' && found.paymentStatus !== 'paid') {
      if (['cancelled', 'refunded'].includes(orderStatus)) {
        throw new ApiError(400, 'Cannot mark COD payment collected on cancelled or refunded order.');
      }
      found.paymentStatus = 'paid';
      found.paymentDetails.providerOrderId = found.paymentDetails?.providerOrderId || `COD-ORD-${found.orderId}`;
      found.paymentDetails.paymentId = `COD-${found.orderId}`;
      found.paymentDetails.signatureVerified = true;
      found.paymentDetails.verifiedAt = new Date();
      found.paymentDetails.failureReason = '';
      found.tracking.timeline.push({
        status: 'cod_paid',
        label: 'Cash on Delivery collected',
        note: buildCodTimelineNote({ note: codNote || note, adminUser }),
        timestamp: new Date(),
      });
      await found.save({ session });
      await upsertCodTransaction(found, session);
      paymentNewlyConfirmed = true;
      return found;
    }

    await found.save({ session });
    return found;
  });

  await notifyOrderStatusUpdated(order).catch(() => {});
  if (paymentNewlyConfirmed) {
    await notifyPaymentConfirmed(order).catch(() => {});
  }
  return order;
}

export async function requestOrderReturn({ orderId, user, reason, items = [] }) {
  const order = await Order.findOne({
    $or: [{ orderId }, { id: orderId }],
    user: user._id,
  });
  if (!order) throw new ApiError(404, 'Order not found.');
  if (order.orderStatus !== 'delivered') {
    throw new ApiError(400, 'Return requests are only permitted for delivered orders.');
  }
  if (order.returnRequest?.status && order.returnRequest.status !== 'none' && order.returnRequest.status !== 'rejected') {
    throw new ApiError(400, `A return request (${order.returnRequest.status}) already exists for this order.`);
  }

  const settings = await getStoreSettings();
  const returnItems = items.length
    ? items
    : order.items.map((i) => ({ productId: i.productId, quantity: i.quantity }));

  order.returnRequest = {
    status: 'requested',
    reason,
    items: returnItems,
    requestedAt: new Date(),
  };
  order.tracking.timeline.push({
    status: 'return_requested',
    label: 'Return requested',
    note: `${reason} (Return window: ${settings.returnWindowHours}h)`,
    timestamp: new Date(),
  });
  await order.save();

  await notifyReturnOrRefund(
    order,
    `Return requested for Order #${order.orderId}`,
    `Your return request for order #${order.orderId} is under review.`,
    'return_update',
  ).catch(() => {});

  return order;
}

export async function reviewOrderReturnAdmin({ orderId, adminUser, decision, adminNote = '' }) {
  const order = await runWithTransaction(async (session) => {
    const settings = await getStoreSettings(session);
    const found = await Order.findOne({ $or: [{ orderId }, { id: orderId }] }).session(session);
    if (!found) throw new ApiError(404, 'Order not found.');
    if (!found.returnRequest || found.returnRequest.status === 'none') {
      throw new ApiError(400, 'No return request found for this order.');
    }

    found.returnRequest.status = decision;
    found.returnRequest.reviewedAt = new Date();
    found.returnRequest.adminNote = adminNote;

    if (decision === 'completed' && !found.stockRestored) {
      found.stockRestored = true;
      for (const reqItem of found.returnRequest.items || []) {
        const orderItem = found.items.find((i) => i.productId === reqItem.productId);
        if (!orderItem) continue;
        const qty = Math.min(reqItem.quantity || orderItem.quantity, orderItem.quantity);
        const updated = await Product.findOneAndUpdate(
          { _id: orderItem.product },
          { $inc: { stock: qty, stockQuantity: qty } },
          { new: true, session },
        );
        if (updated) {
          const prev = updated.stock - qty;
          updated.availability =
            updated.stock <= 0 ? 'Out of stock' : updated.stock <= settings.lowStockThreshold ? 'Low stock' : 'In stock';
          await updated.save({ session });
          await logInventoryChange(
            {
              product: updated,
              type: 'return_restocked',
              quantityDelta: qty,
              previousStock: prev,
              newStock: updated.stock,
              orderId: found.orderId,
              actor: adminUser,
              reason: `Return completed for order ${found.orderId}`,
            },
            session,
          );
        }
      }
      found.orderStatus = 'returned';
      found.status = ORDER_STATUS_LABELS.returned;
    }

    found.tracking.timeline.push({
      status: decision === 'completed' ? 'returned' : `return_${decision}`,
      label: `Return ${decision}`,
      note: adminNote,
      timestamp: new Date(),
    });
    await found.save({ session });
    return found;
  });

  await notifyReturnOrRefund(
    order,
    `Return update for Order #${order.orderId}`,
    `Your return request status is now "${decision}".`,
    'return_update',
  ).catch(() => {});

  return order;
}

export async function recordAdminStockChange({ product, previousStock, newStock, actor, type = 'admin_adjustment', reason = '' }) {
  const delta = newStock - previousStock;
  if (delta === 0) return;
  await logInventoryChange({
    product,
    type,
    quantityDelta: delta,
    previousStock,
    newStock,
    actor,
    reason,
  });
}
