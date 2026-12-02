import bcrypt from 'bcrypt';
import { User } from '../models/User.js';
import { logAdminActivity } from '../services/activityLogService.js';
import {
  notifyEmailVerification,
  notifyPasswordReset,
  notifyRegistration,
} from '../services/notificationService.js';
import {
  REFRESH_COOKIE_NAME,
  generateResetToken,
  getRefreshCookieOptions,
  hashToken,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from '../services/tokenService.js';
import { ApiError } from '../utils/ApiError.js';
import { sendSuccess } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const REFRESH_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000;
const LOCK_DURATION_MS = 15 * 60 * 1000;
const MAX_FAILED_ATTEMPTS = 5;

async function issueSessionTokens(user, req, res) {
  const accessToken = signAccessToken(user);
  const refreshToken = signRefreshToken(user);
  const tokenHash = hashToken(refreshToken);

  const now = Date.now();
  const activeTokens = (user.refreshTokens || []).filter((t) => t.expiresAt && t.expiresAt.getTime() > now);
  activeTokens.push({
    tokenHash,
    expiresAt: new Date(now + REFRESH_TTL_MS),
    userAgent: String(req.headers['user-agent'] || '').slice(0, 180),
  });

  user.refreshTokens = activeTokens.slice(-5);
  await user.save();

  res.cookie(REFRESH_COOKIE_NAME, refreshToken, getRefreshCookieOptions());
  return { accessToken };
}

export const register = asyncHandler(async (req, res) => {
  const { name, email, phone = '', password } = req.body;

  const existing = await User.findOne({ email });
  if (existing) {
    throw new ApiError(409, 'An account with this email already exists.');
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const { tokenHash: verificationHash } = generateResetToken();

  const user = await User.create({
    name,
    email,
    phone,
    passwordHash,
    role: 'customer',
    status: 'active',
    emailVerified: false,
    emailVerificationTokenHash: verificationHash,
    emailVerificationExpiresAt: new Date(Date.now() + VERIFICATION_TTL_MS),
  });

  const { accessToken } = await issueSessionTokens(user, req, res);
  await notifyRegistration(user);

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Account registered successfully',
    data: {
      user: user.toJSON(),
      accessToken,
    },
  });
});

export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  const user = await User.findOne({ email }).select('+passwordHash +refreshTokens +failedLoginAttempts +lockUntil');
  if (!user) {
    throw new ApiError(401, 'Invalid email or password.');
  }
  if (user.status !== 'active') {
    throw new ApiError(403, 'Account is currently inactive or suspended.');
  }
  if (user.lockUntil && user.lockUntil.getTime() > Date.now()) {
    throw new ApiError(429, 'Account temporarily locked due to repeated failed login attempts. Try again later.');
  }

  const matches = await bcrypt.compare(password, user.passwordHash);
  if (!matches) {
    const attempts = (user.failedLoginAttempts || 0) + 1;
    user.failedLoginAttempts = attempts;
    if (attempts >= MAX_FAILED_ATTEMPTS) {
      user.lockUntil = new Date(Date.now() + LOCK_DURATION_MS);
    }
    await user.save();
    throw new ApiError(401, 'Invalid email or password.');
  }

  user.failedLoginAttempts = 0;
  user.lockUntil = null;
  user.lastLoginAt = new Date();
  const { accessToken } = await issueSessionTokens(user, req, res);

  return sendSuccess(res, {
    message: 'Signed in successfully',
    data: {
      user: user.toJSON(),
      accessToken,
    },
  });
});

export const refresh = asyncHandler(async (req, res) => {
  const incomingToken = req.cookies?.[REFRESH_COOKIE_NAME] || req.body?.refreshToken;
  if (!incomingToken) {
    throw new ApiError(401, 'Refresh token missing.');
  }

  let decoded;
  try {
    decoded = verifyRefreshToken(incomingToken);
  } catch {
    res.clearCookie(REFRESH_COOKIE_NAME, { path: '/api' });
    throw new ApiError(401, 'Invalid or expired refresh token.');
  }

  const user = await User.findById(decoded.sub).select('+refreshTokens');
  if (!user || user.status !== 'active') {
    throw new ApiError(401, 'User account not available.');
  }

  const incomingHash = hashToken(incomingToken);
  const matched = (user.refreshTokens || []).find(
    (entry) => entry.tokenHash === incomingHash && entry.expiresAt.getTime() > Date.now(),
  );

  if (!matched) {
    user.refreshTokens = [];
    await user.save();
    res.clearCookie(REFRESH_COOKIE_NAME, { path: '/api' });
    throw new ApiError(401, 'Refresh token reuse detected or expired. Please sign in again.');
  }

  user.refreshTokens = user.refreshTokens.filter((entry) => entry.tokenHash !== incomingHash);
  const { accessToken } = await issueSessionTokens(user, req, res);

  return sendSuccess(res, {
    message: 'Session refreshed successfully',
    data: {
      user: user.toJSON(),
      accessToken,
    },
  });
});

export const logout = asyncHandler(async (req, res) => {
  const incomingToken = req.cookies?.[REFRESH_COOKIE_NAME] || req.body?.refreshToken;
  if (incomingToken) {
    try {
      const decoded = verifyRefreshToken(incomingToken);
      const tokenHash = hashToken(incomingToken);
      await User.findByIdAndUpdate(decoded.sub, {
        $pull: { refreshTokens: { tokenHash } },
      });
    } catch {
      // Ignore expired tokens on logout
    }
  }

  res.clearCookie(REFRESH_COOKIE_NAME, { path: '/api' });
  return sendSuccess(res, { message: 'Logged out successfully', data: null });
});

export const verifyEmail = asyncHandler(async (req, res) => {
  const { token } = req.body;
  const tokenHash = hashToken(token);

  const user = await User.findOne({
    emailVerificationTokenHash: tokenHash,
    emailVerificationExpiresAt: { $gt: new Date() },
  }).select('+emailVerificationTokenHash +emailVerificationExpiresAt');

  if (!user) {
    throw new ApiError(400, 'Email verification token is invalid or has expired.');
  }

  user.emailVerified = true;
  user.emailVerificationTokenHash = undefined;
  user.emailVerificationExpiresAt = undefined;
  await user.save();

  await notifyEmailVerification(user, { verified: true });

  return sendSuccess(res, {
    message: 'Email verified successfully',
    data: { user: user.toJSON() },
  });
});

export const resendVerification = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).select('+emailVerificationTokenHash +emailVerificationExpiresAt');
  if (!user) throw new ApiError(404, 'User not found.');
  if (user.emailVerified) {
    return sendSuccess(res, { message: 'Email is already verified.', data: { verified: true } });
  }

  const { tokenHash } = generateResetToken();
  user.emailVerificationTokenHash = tokenHash;
  user.emailVerificationExpiresAt = new Date(Date.now() + VERIFICATION_TTL_MS);
  await user.save();

  await notifyEmailVerification(user, { verified: false });

  return sendSuccess(res, {
    message: 'Verification email instructions queued.',
    data: { ok: true },
  });
});

export const forgotPassword = asyncHandler(async (req, res) => {
  const { email } = req.body;
  const user = await User.findOne({ email }).select('+passwordResetTokenHash +passwordResetExpiresAt');

  if (user && user.status === 'active') {
    const { tokenHash } = generateResetToken();
    user.passwordResetTokenHash = tokenHash;
    user.passwordResetExpiresAt = new Date(Date.now() + 15 * 60 * 1000);
    await user.save();
    await notifyPasswordReset(user);
  }

  return sendSuccess(res, {
    message: 'If an account matches that email, password reset instructions have been prepared.',
    data: { ok: true },
  });
});

export const resetPassword = asyncHandler(async (req, res) => {
  const { token, newPassword } = req.body;
  const tokenHash = hashToken(token);

  const user = await User.findOne({
    passwordResetTokenHash: tokenHash,
    passwordResetExpiresAt: { $gt: new Date() },
  }).select('+passwordHash +refreshTokens +passwordResetTokenHash +passwordResetExpiresAt');

  if (!user) {
    throw new ApiError(400, 'Password reset token is invalid or has expired.');
  }

  user.passwordHash = await bcrypt.hash(newPassword, 12);
  user.passwordChangedAt = new Date();
  user.passwordResetTokenHash = undefined;
  user.passwordResetExpiresAt = undefined;
  user.failedLoginAttempts = 0;
  user.lockUntil = null;
  user.refreshTokens = [];
  await user.save();

  res.clearCookie(REFRESH_COOKIE_NAME, { path: '/api' });
  return sendSuccess(res, { message: 'Password has been reset successfully. Please sign in.', data: { ok: true } });
});

export const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  const user = await User.findById(req.user._id).select('+passwordHash +refreshTokens');
  if (!user) {
    throw new ApiError(404, 'User not found.');
  }

  const valid = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!valid) {
    throw new ApiError(401, 'Current password is incorrect.');
  }

  if (currentPassword === newPassword) {
    throw new ApiError(400, 'New password must be different from your current password.');
  }

  user.passwordHash = await bcrypt.hash(newPassword, 12);
  user.passwordChangedAt = new Date();
  user.refreshTokens = [];
  const { accessToken } = await issueSessionTokens(user, req, res);

  if (user.role === 'admin') {
    await logAdminActivity({
      admin: user,
      action: 'ADMIN_PASSWORD_CHANGED',
      entity: 'User',
      entityId: String(user._id),
      summary: `Administrator ${user.email} rotated their account password`,
      req,
    });
  }

  return sendSuccess(res, {
    message: 'Password updated successfully',
    data: { user: user.toJSON(), accessToken },
  });
});

export const getMe = asyncHandler(async (req, res) => {
  return sendSuccess(res, {
    message: 'Current user fetched successfully',
    data: req.user.toJSON(),
  });
});
