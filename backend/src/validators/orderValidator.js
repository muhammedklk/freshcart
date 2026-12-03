import { z } from 'zod';

export const createOrderSchema = z.object({
  customer: z.object({
    name: z.string().trim().min(2, 'Full name is required'),
    email: z.string().trim().email('Valid email is required'),
    phone: z
      .string()
      .trim()
      .transform((v) => v.replace(/[\s()-]/g, '').replace(/^\+91(?=\d{10}$)/, ''))
      .refine((v) => /^\d{10}$/.test(v), 'Use a 10-digit mobile number'),
    address: z.string().trim().min(3, 'Street address is required'),
    city: z.string().trim().min(2, 'City is required'),
    state: z.string().trim().min(2, 'State is required'),
    pin: z
      .string()
      .trim()
      .transform((v) => v.replace(/\s+/g, ''))
      .refine((v) => /^\d{6}$/.test(v), 'Use a 6-digit PIN code'),
    instructions: z.string().trim().max(300).optional().default(''),
    payment: z.enum(['cod', 'upi', 'online']).optional().default('cod'),
  }),
  items: z
    .array(
      z.object({
        id: z.string().trim().optional(),
        productId: z.string().trim().optional(),
        unit: z.string().trim().optional(),
        quantity: z.coerce.number().int().min(1).max(99),
      }),
    )
    .optional(),
  couponCode: z.string().trim().optional().default(''),
  payment: z.enum(['cod', 'upi', 'online']).optional(),
  idempotencyKey: z.string().trim().min(6).max(120).optional(),
});

export const cancelOrderSchema = z.object({
  reason: z.string().trim().max(300).optional().default('Cancelled by customer'),
});

export const updateOrderStatusSchema = z.object({
  orderStatus: z.enum([
    'pending',
    'confirmed',
    'processing',
    'preparing',
    'packed',
    'shipped',
    'out_for_delivery',
    'delivered',
    'cancelled',
    'returned',
    'refunded',
  ]),
  note: z.string().trim().max(300).optional().default(''),
  courier: z.string().trim().max(100).optional(),
  trackingNumber: z.string().trim().max(100).optional(),
  codCollected: z.boolean().optional().default(false),
  codNote: z.string().trim().max(300).optional().default(''),
});

export const collectCodSchema = z.object({
  note: z.string().trim().max(300).optional().default('Cash collected upon delivery'),
  collectedBy: z.string().trim().max(100).optional().default(''),
  markDelivered: z.boolean().optional().default(false),
});

export const returnRequestSchema = z.object({
  reason: z.string().trim().min(5, 'Please provide a reason for your return request').max(400),
  items: z
    .array(
      z.object({
        productId: z.string().trim().min(1),
        quantity: z.coerce.number().int().min(1).max(99),
      }),
    )
    .optional(),
});

export const reviewReturnSchema = z.object({
  decision: z.enum(['approved', 'rejected', 'completed']),
  adminNote: z.string().trim().max(300).optional().default(''),
});

export const createPaymentOrderSchema = z.object({
  orderId: z.string().trim().min(3),
});

export const verifyPaymentSchema = z.object({
  orderId: z.string().trim().min(3),
  providerOrderId: z.string().trim().min(3),
  providerPaymentId: z.string().trim().min(3),
  signature: z.string().trim().min(8),
});

export const refundPaymentSchema = z.object({
  amount: z.coerce.number().min(1).optional(),
  reason: z.string().trim().max(250).optional().default('Admin initiated refund'),
});

