import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const backendRoot = path.resolve(__dirname, '../..');
const repoRoot = path.resolve(backendRoot, '..');

// Load backend/.env first, then root .env (Vercel/platform env vars always take precedence)
dotenv.config({ path: path.join(backendRoot, '.env') });
dotenv.config({ path: path.join(repoRoot, '.env') });

const nodeEnv = process.env.NODE_ENV || 'development';
const isProd = nodeEnv === 'production';
const isVercel = process.env.VERCEL === '1' || Boolean(process.env.VERCEL_ENV);
const useMemoryDb = !isProd && !isVercel && process.env.USE_MEMORY_DB === 'true';

function normalizeOrigin(raw) {
  if (!raw) return '';
  const trimmed = String(raw).trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed.replace(/\/+$/, '');
  return `https://${trimmed.replace(/\/+$/, '')}`;
}

const vercelOrigins = [
  process.env.VERCEL_URL,
  process.env.VERCEL_BRANCH_URL,
  process.env.VERCEL_PROJECT_PRODUCTION_URL,
]
  .map(normalizeOrigin)
  .filter(Boolean);

function getSecret(name, fallbackDevSecret) {
  const val = process.env[name];
  if (val && val.trim().length >= 16) return val.trim();
  if (isProd) {
    throw new Error(`Missing or insecure required environment variable: ${name}`);
  }
  return fallbackDevSecret;
}

export const env = {
  nodeEnv,
  isProd,
  isVercel,
  port: Number(process.env.PORT || 5000),
  mongodbUri: (process.env.MONGODB_URI || (!isProd && !isVercel ? 'mongodb://127.0.0.1:27017/freshcart' : '')).trim(),
  useMemoryDb,
  jwtAccessSecret: getSecret('JWT_ACCESS_SECRET', 'freshcart-dev-only-access-secret-key-change-me'),
  jwtRefreshSecret: getSecret('JWT_REFRESH_SECRET', 'freshcart-dev-only-refresh-secret-key-change-me'),
  jwtAccessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '15m',
  jwtRefreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
  clientUrls: Array.from(
    new Set([
      ...(process.env.CLIENT_URL || 'http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,http://127.0.0.1:4173')
        .split(',')
        .map(normalizeOrigin)
        .filter(Boolean),
      ...vercelOrigins,
    ]),
  ),
  cloudinary: {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME || '',
    apiKey: process.env.CLOUDINARY_API_KEY || '',
    apiSecret: process.env.CLOUDINARY_API_SECRET || '',
  },
  payment: {
    provider: (process.env.PAYMENT_PROVIDER || 'razorpay').toLowerCase(),
    razorpayKeyId: process.env.RAZORPAY_KEY_ID || '',
    razorpayKeySecret: process.env.RAZORPAY_KEY_SECRET || '',
    razorpayWebhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET || '',
  },
  smtp: {
    host: process.env.SMTP_HOST || '',
    port: Number(process.env.SMTP_PORT || 587),
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    from: process.env.SMTP_FROM || 'FreshCart <no-reply@freshcart.demo>',
  },
  initialAdmin: {
    email: (process.env.ADMIN_EMAIL || '').trim().toLowerCase(),
    password: process.env.ADMIN_PASSWORD || '',
    name: (process.env.ADMIN_NAME || '').trim(),
  },
  seedAdmin: {
    email:
      process.env.SEED_ADMIN_EMAIL ||
      (nodeEnv === 'test' || useMemoryDb ? 'admin@freshcart.demo' : ''),
    password:
      process.env.SEED_ADMIN_PASSWORD ||
      (nodeEnv === 'test' || useMemoryDb ? 'Admin@FreshCart2026' : ''),
  },
};

export function isCloudinaryConfigured() {
  return Boolean(env.cloudinary.cloudName && env.cloudinary.apiKey && env.cloudinary.apiSecret);
}

export function isRazorpayConfigured() {
  return Boolean(env.payment.razorpayKeyId && env.payment.razorpayKeySecret);
}

export function isEmailConfigured() {
  return Boolean(env.smtp.host && env.smtp.user && env.smtp.pass);
}

