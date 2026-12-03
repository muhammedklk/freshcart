import nodemailer from 'nodemailer';
import { env, isEmailConfigured } from '../config/env.js';
import { Notification } from '../models/Notification.js';

let transporter = null;

function getTransporter() {
  if (!isEmailConfigured()) return null;
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: env.smtp.host,
      port: env.smtp.port,
      secure: env.smtp.port === 465,
      auth: {
        user: env.smtp.user,
        pass: env.smtp.pass,
      },
      connectionTimeout: 5000,
      greetingTimeout: 5000,
      socketTimeout: 5000,
    });
  }
  return transporter;
}

async function dispatchEmail({ to, subject, text, html }) {
  const mailer = getTransporter();
  if (!mailer || !to) {
    return {
      deliveryStatus: 'queued_fallback',
      providerNote: 'SMTP credentials not configured; stored in notifications log.',
    };
  }
  try {
    const info = await mailer.sendMail({
      from: env.smtp.from,
      to,
      subject,
      text,
      html: html || `<p>${text}</p>`,
    });
    return {
      deliveryStatus: 'sent',
      providerNote: `Sent via SMTP (${info.messageId})`,
    };
  } catch (err) {
    return {
      deliveryStatus: 'failed',
      providerNote: err?.message || 'SMTP dispatch failed',
    };
  }
}

export async function createAndDispatchNotification({
  userId = null,
  audience = 'customer',
  channel = 'both',
  type,
  title,
  message,
  recipientEmail = '',
  metadata = {},
}) {
  let delivery = { deliveryStatus: 'in_app_only', providerNote: 'In-app notification only' };
  if (channel === 'email' || channel === 'both') {
    delivery = await dispatchEmail({
      to: recipientEmail,
      subject: title,
      text: message,
    });
  }

  return Notification.create({
    user: userId,
    audience,
    channel,
    type,
    title,
    message,
    recipientEmail,
    deliveryStatus: delivery.deliveryStatus,
    providerNote: delivery.providerNote,
    metadata,
  });
}

export async function notifyRegistration(user) {
  return createAndDispatchNotification({
    userId: user._id,
    audience: 'customer',
    type: 'registration',
    title: 'Welcome to FreshCart!',
    message: `Hi ${user.name}, your FreshCart account is ready. Please verify your email address to unlock full account recovery and alerts.`,
    recipientEmail: user.email,
    metadata: { userId: String(user._id) },
  });
}

export async function notifyEmailVerification(user, { verified = false } = {}) {
  return createAndDispatchNotification({
    userId: user._id,
    audience: 'customer',
    type: 'email_verification',
    title: verified ? 'Email address verified' : 'Verify your FreshCart email',
    message: verified
      ? `Your email ${user.email} has been verified cleanly.`
      : `Verification token generated for ${user.email} (valid for 24 hours).`,
    recipientEmail: user.email,
    metadata: { verified },
  });
}

export async function notifyPasswordReset(user) {
  return createAndDispatchNotification({
    userId: user._id,
    audience: 'customer',
    type: 'password_reset',
    title: 'Password reset requested',
    message: `A password reset link/token was requested for ${user.email}. It expires in 15 minutes.`,
    recipientEmail: user.email,
  });
}

export async function notifyOrderConfirmed(order) {
  return createAndDispatchNotification({
    userId: order.user,
    audience: 'customer',
    type: 'order_confirmation',
    title: `Order #${order.orderId} confirmed`,
    message: `Thank you! Your order #${order.orderId} totaling ₹${order.total} has been received.`,
    recipientEmail: order.customer?.email || '',
    metadata: { orderId: order.orderId, total: order.total },
  });
}

export async function notifyOrderStatusUpdated(order) {
  return createAndDispatchNotification({
    userId: order.user,
    audience: 'customer',
    type: 'order_status',
    title: `Order #${order.orderId} update: ${order.status}`,
    message: `Order #${order.orderId} is now "${order.status}".`,
    recipientEmail: order.customer?.email || '',
    metadata: { orderId: order.orderId, orderStatus: order.orderStatus },
  });
}

export async function notifyPaymentConfirmed(order) {
  return createAndDispatchNotification({
    userId: order.user,
    audience: 'customer',
    type: 'payment_confirmation',
    title: `Payment received for Order #${order.orderId}`,
    message: `Payment of ₹${order.total} for order #${order.orderId} has been verified.`,
    recipientEmail: order.customer?.email || '',
    metadata: { orderId: order.orderId, total: order.total, paymentStatus: order.paymentStatus },
  });
}

export async function notifyOrderCancelled(order) {
  return createAndDispatchNotification({
    userId: order.user,
    audience: 'customer',
    type: 'order_cancelled',
    title: `Order #${order.orderId} cancelled`,
    message: `Your order #${order.orderId} has been cancelled and reserved inventory has been released.`,
    recipientEmail: order.customer?.email || '',
    metadata: { orderId: order.orderId },
  });
}

export async function notifyReturnOrRefund(order, title, message, type = 'refund_update') {
  return createAndDispatchNotification({
    userId: order.user,
    audience: 'customer',
    type,
    title,
    message,
    recipientEmail: order.customer?.email || '',
    metadata: { orderId: order.orderId, paymentStatus: order.paymentStatus, orderStatus: order.orderStatus },
  });
}

export async function notifyAdminsLowStock(lowStockProducts = []) {
  if (!lowStockProducts.length) return null;
  const names = lowStockProducts.map((p) => `${p.name} (${p.stock} left)`).join(', ');
  return createAndDispatchNotification({
    userId: null,
    audience: 'admin',
    channel: 'in_app',
    type: 'low_stock_alert',
    title: `Low stock alert (${lowStockProducts.length} item${lowStockProducts.length > 1 ? 's' : ''})`,
    message: `Restock recommended for: ${names}`,
    metadata: { products: lowStockProducts.map((p) => ({ id: p.id, sku: p.sku, stock: p.stock })) },
  });
}

