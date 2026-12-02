import { z } from 'zod';

export const createProductSchema = z.object({
  id: z.string().trim().optional(),
  name: z.string().trim().min(2).max(160),
  slug: z.string().trim().optional(),
  sku: z.string().trim().min(2).max(60).optional(),
  brand: z.string().trim().min(1).max(80),
  category: z.string().trim().min(1).max(80),
  description: z.string().trim().max(2000).optional().default(''),
  shortDescription: z.string().trim().max(300).optional().default(''),
  image: z.string().trim().url(),
  images: z.array(z.string().trim().url()).optional(),
  price: z.coerce.number().min(1),
  originalPrice: z.coerce.number().min(1).nullable().optional(),
  badge: z.string().trim().max(40).optional(),
  unit: z.string().trim().min(1).max(40),
  weight: z.string().trim().max(40).optional(),
  variants: z
    .array(
      z.object({
        label: z.string().trim().min(1),
        unit: z.string().trim().min(1),
        price: z.coerce.number().min(1),
        originalPrice: z.coerce.number().min(1).nullable().optional(),
      }),
    )
    .optional(),
  stock: z.coerce.number().int().min(0).default(25),
  featured: z.boolean().optional().default(false),
  bestseller: z.boolean().optional().default(false),
  isNew: z.boolean().optional().default(false),
  trending: z.boolean().optional().default(false),
  status: z.enum(['active', 'inactive', 'draft']).optional().default('active'),
  specs: z
    .object({
      brand: z.string().optional(),
      netWeight: z.string().optional(),
      shelfLife: z.string().optional(),
      storage: z.string().optional(),
      origin: z.string().optional(),
    })
    .optional(),
});

export const updateProductSchema = createProductSchema.partial();

export const stockUpdateSchema = z.object({
  stock: z.coerce.number().int().min(0, 'Stock cannot be negative'),
  reason: z.string().trim().max(300).optional().default('Manual admin stock update'),
});

export const categorySchema = z.object({
  id: z.string().trim().optional(),
  name: z.string().trim().min(2).max(80),
  slug: z.string().trim().optional(),
  description: z.string().trim().max(300).optional().default(''),
  image: z.string().trim().url(),
  icon: z.string().trim().optional().default('Leaf'),
  displayOrder: z.coerce.number().int().min(1).optional().default(1),
  status: z.enum(['active', 'inactive']).optional().default('active'),
});

export const brandSchema = z.object({
  id: z.string().trim().optional(),
  name: z.string().trim().min(2).max(80),
  slug: z.string().trim().optional(),
  logo: z.string().trim().url().or(z.literal('')).optional().default(''),
  description: z.string().trim().max(400).optional().default(''),
  status: z.enum(['active', 'inactive']).optional().default('active'),
});

export const bannerSchema = z.object({
  id: z.string().trim().optional(),
  placement: z.string().trim().optional().default('hero'),
  eyebrow: z.string().trim().optional().default(''),
  title: z.string().trim().min(2).max(160),
  subtitle: z.string().trim().max(240).optional().default(''),
  italicTitle: z.string().trim().optional().default(''),
  description: z.string().trim().max(500).optional().default(''),
  image: z.string().trim().url().or(z.literal('')).optional().default(''),
  mobileImage: z.string().trim().url().or(z.literal('')).optional().default(''),
  link: z.string().trim().optional().default('/shop'),
  ctaLabel: z.string().trim().optional().default('Shop now'),
  promoCode: z.string().trim().optional().default(''),
  startDate: z.coerce.date().nullable().optional().default(null),
  endDate: z.coerce.date().nullable().optional().default(null),
  displayOrder: z.coerce.number().int().min(1).optional().default(1),
  active: z.boolean().optional().default(true),
});

export const couponSchema = z.object({
  code: z.string().trim().min(3).max(30).toUpperCase(),
  type: z.enum(['flat', 'percent']),
  value: z.coerce.number().min(1),
  minOrder: z.coerce.number().min(0).optional().default(0),
  maxDiscount: z.coerce.number().min(0).nullable().optional().default(null),
  description: z.string().trim().max(200).optional().default(''),
  expiryDate: z.coerce.date().nullable().optional().default(null),
  usageLimit: z.coerce.number().int().min(1).nullable().optional().default(null),
  perCustomerLimit: z.coerce.number().int().min(1).nullable().optional().default(null),
  active: z.boolean().optional().default(true),
});

export const validateCouponSchema = z.object({
  code: z.string().trim().min(1, 'Enter a promo code'),
  subtotal: z.coerce.number().min(0).optional(),
});

export const reviewSchema = z.object({
  author: z.string().trim().max(80).optional(),
  rating: z.coerce.number().int().min(1).max(5),
  comment: z.string().trim().min(3, 'Review comment must be at least 3 characters').max(1000),
});

export const updateReviewSchema = z.object({
  rating: z.coerce.number().int().min(1).max(5).optional(),
  comment: z.string().trim().min(3, 'Review comment must be at least 3 characters').max(1000).optional(),
});

export const bulkProductsSchema = z.object({
  ids: z.array(z.string().trim().min(1)).min(1, 'At least one product ID is required').max(100),
  action: z.enum(['update_status', 'adjust_stock', 'set_featured', 'delete']),
  status: z.enum(['active', 'inactive', 'draft']).optional(),
  stockDelta: z.coerce.number().int().optional(),
  featured: z.boolean().optional(),
});

export const reorderCategoriesSchema = z.object({
  orders: z.array(
    z.object({
      id: z.string().trim().min(1),
      displayOrder: z.coerce.number().int().min(1),
    }),
  ).min(1),
});

export const storeSettingsSchema = z.object({
  storeName: z.string().trim().min(2).max(100).optional(),
  storeLogo: z.string().trim().url().or(z.literal('')).optional(),
  supportEmail: z.string().trim().email().optional(),
  supportPhone: z.string().trim().max(30).optional(),
  currency: z.string().trim().min(3).max(6).toUpperCase().optional(),
  storeAvailable: z.boolean().optional(),
  maintenanceMode: z.boolean().optional(),
  deliveryFee: z.coerce.number().min(0).optional(),
  freeDeliveryThreshold: z.coerce.number().min(0).optional(),
  expressEtaMinutes: z.coerce.number().int().min(5).optional(),
  minimumOrderAmount: z.coerce.number().min(0).optional(),
  autoDiscountThreshold: z.coerce.number().min(0).optional(),
  autoDiscountAmount: z.coerce.number().min(0).optional(),
  taxRate: z.coerce.number().min(0).max(50).optional(),
  taxIncludedInPrice: z.boolean().optional(),
  returnWindowHours: z.coerce.number().int().min(1).optional(),
  lowStockThreshold: z.coerce.number().int().min(1).optional(),
  serviceableCities: z.array(z.string().trim().min(1)).optional(),
  serviceablePinPrefixes: z.array(z.string().trim().min(1)).optional(),
  deliverySlots: z
    .array(
      z.object({
        id: z.string().trim().min(1),
        label: z.string().trim().min(1),
        window: z.string().trim().min(1),
        active: z.boolean().default(true),
      }),
    )
    .optional(),
});

const ADMIN_PERMISSIONS = z.enum(['all', 'catalog', 'inventory', 'orders', 'customers', 'marketing', 'finance', 'settings', 'admins']);

export const createAdminUserSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().toLowerCase(),
  phone: z.string().trim().max(20).optional().default(''),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters long')
    .max(128)
    .refine((val) => /[a-z]/.test(val) && /[A-Z]/.test(val) && /[\d\W]/.test(val), {
      message: 'Password must include uppercase, lowercase, and at least one number or symbol',
    }),
  permissions: z.array(ADMIN_PERMISSIONS).min(1).default(['catalog', 'orders']),
  status: z.enum(['active', 'inactive']).optional().default('active'),
});

export const updateAdminUserSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  phone: z.string().trim().max(20).optional(),
  permissions: z.array(ADMIN_PERMISSIONS).min(1).optional(),
  status: z.enum(['active', 'inactive', 'suspended']).optional(),
});

