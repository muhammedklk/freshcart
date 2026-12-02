import { z } from 'zod';

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100).optional(),
  phone: z.string().trim().max(20).optional(),
  email: z.string().trim().email('Enter a valid email address').toLowerCase().optional(),
  profileImage: z.string().trim().url('Profile image must be a valid URL').or(z.literal('')).optional(),
  settings: z
    .object({
      emailUpdates: z.boolean().optional(),
      orderUpdates: z.boolean().optional(),
    })
    .optional(),
});

export const addressSchema = z.object({
  id: z.string().trim().optional(),
  label: z.string().trim().max(40).optional().default('Home'),
  fullName: z.string().trim().min(2, 'Recipient name is required').max(100),
  phone: z.string().trim().regex(/^\d{10}$/, 'Use a 10-digit mobile number'),
  street: z.string().trim().min(3, 'Street address is required').max(250),
  city: z.string().trim().min(2, 'City is required').max(80),
  state: z.string().trim().min(2, 'State is required').max(80),
  pin: z.string().trim().regex(/^\d{6}$/, 'Use a valid 6-digit PIN code'),
  instructions: z.string().trim().max(300).optional().default(''),
  isDefault: z.boolean().optional().default(false),
});

