import bcrypt from 'bcrypt';
import { z } from 'zod';
import { env } from '../config/env.js';
import { User } from '../models/User.js';

const BCRYPT_ROUNDS = 12;

const adminSetupSchema = z.object({
  name: z
    .string({ required_error: 'ADMIN_NAME is required' })
    .trim()
    .min(2, 'ADMIN_NAME must be at least 2 characters long')
    .max(100, 'ADMIN_NAME must be 100 characters or fewer'),
  email: z
    .string({ required_error: 'ADMIN_EMAIL is required' })
    .trim()
    .email('ADMIN_EMAIL must be a valid email address')
    .toLowerCase(),
  password: z
    .string({ required_error: 'ADMIN_PASSWORD is required' })
    .min(8, 'ADMIN_PASSWORD must be at least 8 characters long')
    .max(128, 'ADMIN_PASSWORD must be 128 characters or fewer')
    .refine((val) => /[a-z]/.test(val) && /[A-Z]/.test(val) && /[\d\W]/.test(val), {
      message: 'ADMIN_PASSWORD must include uppercase, lowercase, and at least one number or symbol',
    }),
});

/**
 * Validates and normalizes environment-provided Super Admin bootstrap fields.
 */
export function validateAdminBootstrapInput(input = {}) {
  const raw = {
    name: input.name ?? process.env.ADMIN_NAME ?? env.initialAdmin.name ?? '',
    email: input.email ?? process.env.ADMIN_EMAIL ?? env.initialAdmin.email ?? '',
    password: input.password ?? process.env.ADMIN_PASSWORD ?? env.initialAdmin.password ?? '',
  };

  const parsed = adminSetupSchema.safeParse(raw);
  if (!parsed.success) {
    const details = parsed.error.issues.map((i) => `${i.path.join('.') || 'config'}: ${i.message}`).join('; ');
    throw new Error(`Invalid admin bootstrap configuration (${details})`);
  }
  return parsed.data;
}

/**
 * Safely creates the initial Super Admin account in MongoDB when none exists.
 * Never duplicates admins and never overwrites or resets existing passwords.
 */
export async function createInitialSuperAdmin(input = {}) {
  const { name, email, password } = validateAdminBootstrapInput(input);

  const existingAdmin = await User.findOne({ role: 'admin' }).sort({ createdAt: 1 });
  if (existingAdmin) {
    return {
      created: false,
      alreadyExists: true,
      reason:
        existingAdmin.email === email
          ? 'same_email_admin_exists'
          : 'another_admin_exists',
      message: `An administrator account already exists (${existingAdmin.email}). Duplicate creation was blocked and existing credentials were not modified.`,
      admin: existingAdmin.toJSON(),
    };
  }

  const existingEmailOwner = await User.findOne({ email });
  if (existingEmailOwner) {
    throw new Error(
      `Cannot create Super Admin: email "${email}" already belongs to an existing ${existingEmailOwner.role} account.`,
    );
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  const created = await User.create({
    name,
    email,
    phone: '',
    passwordHash,
    role: 'admin',
    permissions: ['all'],
    status: 'active',
    emailVerified: true,
  });

  const savedCheck = await User.findById(created._id).select('+passwordHash');
  const bcryptHashVerified = Boolean(
    savedCheck?.passwordHash &&
      savedCheck.passwordHash.startsWith('$2') &&
      savedCheck.passwordHash !== password &&
      (await bcrypt.compare(password, savedCheck.passwordHash)),
  );

  return {
    created: true,
    alreadyExists: false,
    reason: 'created_initial_super_admin',
    message: `Initial Super Admin "${created.email}" created cleanly in MongoDB.`,
    admin: created.toJSON(),
    bcryptHashVerified,
  };
}

