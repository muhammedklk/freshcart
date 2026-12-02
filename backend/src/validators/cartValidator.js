import { z } from 'zod';

export const addCartItemSchema = z.object({
  productId: z.string().trim().min(1, 'Product identifier is required'),
  unit: z.string().trim().optional(),
  quantity: z.coerce.number().int().min(1).max(99).default(1),
});

export const updateCartItemSchema = z.object({
  quantity: z.coerce.number().int().min(0).max(99),
});

export const replaceCartSchema = z.object({
  items: z
    .array(
      z.object({
        id: z.string().trim().optional(),
        productId: z.string().trim().optional(),
        unit: z.string().trim().optional(),
        quantity: z.coerce.number().int().min(1).max(99),
      }),
    )
    .max(100),
  couponCode: z.string().trim().optional(),
});

export const replaceWishlistSchema = z.object({
  items: z.array(z.string().trim().min(1)).max(200),
});

