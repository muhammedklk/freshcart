import { z } from 'zod';

const strongPassword = z
  .string()
  .min(6, 'Password must be at least 6 characters long')
  .max(128, 'Password is too long');

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100),
  email: z.string().trim().email('Enter a valid email address').toLowerCase(),
  phone: z.string().trim().max(20).optional().default(''),
  password: strongPassword,
});

export const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address').toLowerCase(),
  password: z.string().min(1, 'Password is required'),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Enter a valid email address').toLowerCase(),
});

export const resetPasswordSchema = z.object({
  token: z.string().trim().min(10, 'Invalid password reset token'),
  newPassword: strongPassword,
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z
    .string()
    .min(8, 'New password must be at least 8 characters long')
    .max(128, 'Password is too long')
    .refine((val) => /[a-z]/.test(val) && /[A-Z]/.test(val) && /[\d\W]/.test(val), {
      message: 'New password must include uppercase, lowercase, and at least one number or symbol',
    }),
});

export const verifyEmailSchema = z.object({
  token: z.string().trim().min(10, 'Invalid verification token'),
});

