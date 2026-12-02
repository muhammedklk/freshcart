import crypto from 'node:crypto';
import { Address } from '../models/Address.js';
import { User } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { sendSuccess } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

async function syncUserAddressesSnapshot(userId) {
  const docs = await Address.find({ user: userId }).sort({ isDefault: -1, createdAt: -1 });
  const snapshot = docs.map((d) => ({
    id: d.id,
    label: d.label,
    fullName: d.fullName,
    phone: d.phone,
    street: d.street,
    city: d.city,
    state: d.state,
    pin: d.pin,
    instructions: d.instructions,
    isDefault: d.isDefault,
  }));
  await User.findByIdAndUpdate(userId, { $set: { addresses: snapshot } });
  return docs;
}

export const getProfile = asyncHandler(async (req, res) => {
  return sendSuccess(res, {
    message: 'Profile fetched successfully',
    data: req.user.toJSON(),
  });
});

export const updateProfile = asyncHandler(async (req, res) => {
  const { name, phone, email, profileImage, settings } = req.body;
  const user = await User.findById(req.user._id);
  if (!user) throw new ApiError(404, 'User not found.');

  if (email && email.toLowerCase() !== user.email) {
    const conflict = await User.findOne({ email: email.toLowerCase(), _id: { $ne: user._id } });
    if (conflict) throw new ApiError(409, 'Email is already registered by another user.');
    user.email = email.toLowerCase();
    user.emailVerified = false;
  }

  if (name !== undefined) user.name = name;
  if (phone !== undefined) user.phone = phone;
  if (profileImage !== undefined) user.profileImage = profileImage;
  if (settings) {
    user.settings = {
      emailUpdates: settings.emailUpdates ?? user.settings?.emailUpdates ?? true,
      orderUpdates: settings.orderUpdates ?? user.settings?.orderUpdates ?? true,
    };
  }

  await user.save();
  return sendSuccess(res, {
    message: 'Profile updated successfully',
    data: user.toJSON(),
  });
});

export const updateSettings = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id);
  if (!user) throw new ApiError(404, 'User not found.');
  user.settings = {
    emailUpdates: req.body.emailUpdates ?? user.settings?.emailUpdates ?? true,
    orderUpdates: req.body.orderUpdates ?? user.settings?.orderUpdates ?? true,
  };
  await user.save();
  return sendSuccess(res, {
    message: 'Account settings updated successfully',
    data: user.settings,
  });
});

export const deactivateAccount = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id);
  if (!user) throw new ApiError(404, 'User not found.');
  if (user.role === 'admin') {
    throw new ApiError(400, 'Administrator accounts cannot self-deactivate through customer settings.');
  }
  user.status = 'inactive';
  await user.save();
  return sendSuccess(res, {
    message: 'Account deactivated successfully',
    data: { status: user.status },
  });
});

export const listAddresses = asyncHandler(async (req, res) => {
  let docs = await Address.find({ user: req.user._id }).sort({ isDefault: -1, createdAt: -1 });
  // Backfill normalized Address collection from embedded addresses if migrated from earlier records
  if (!docs.length && req.user.addresses?.length) {
    for (const a of req.user.addresses) {
      await Address.findOneAndUpdate(
        { id: a.id },
        { $set: { ...(a.toObject ? a.toObject() : a), user: req.user._id } },
        { upsert: true, new: true },
      );
    }
    docs = await Address.find({ user: req.user._id }).sort({ isDefault: -1, createdAt: -1 });
  }
  return sendSuccess(res, {
    message: 'Addresses fetched successfully',
    data: docs,
  });
});

export const saveAddress = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id);
  if (!user) throw new ApiError(404, 'User not found.');

  const addressId = req.params.id || req.body.id || `addr-${crypto.randomUUID().slice(0, 8)}`;
  const existing = await Address.findOne({ id: addressId, user: user._id });
  const totalCount = await Address.countDocuments({ user: user._id });
  const shouldBeDefault = Boolean(req.body.isDefault) || totalCount === 0;

  if (shouldBeDefault) {
    await Address.updateMany({ user: user._id }, { $set: { isDefault: false } });
  }

  await Address.findOneAndUpdate(
    { id: addressId, user: user._id },
    {
      $set: {
        ...req.body,
        id: addressId,
        user: user._id,
        isDefault: shouldBeDefault,
      },
    },
    { upsert: true, new: true, runValidators: true },
  );

  const docs = await syncUserAddressesSnapshot(user._id);

  return sendSuccess(res, {
    statusCode: existing ? 200 : 201,
    message: 'Address saved successfully',
    data: docs,
  });
});

export const deleteAddress = asyncHandler(async (req, res) => {
  const deleted = await Address.findOneAndDelete({ id: req.params.id, user: req.user._id });
  if (!deleted) {
    throw new ApiError(404, 'Address not found.');
  }

  const remaining = await Address.find({ user: req.user._id }).sort({ isDefault: -1, createdAt: -1 });
  if (remaining.length && !remaining.some((a) => a.isDefault)) {
    remaining[0].isDefault = true;
    await remaining[0].save();
  }

  const docs = await syncUserAddressesSnapshot(req.user._id);
  return sendSuccess(res, {
    message: 'Address deleted successfully',
    data: docs,
  });
});

export const setDefaultAddress = asyncHandler(async (req, res) => {
  const target = await Address.findOne({ id: req.params.id, user: req.user._id });
  if (!target) throw new ApiError(404, 'Address not found.');

  await Address.updateMany({ user: req.user._id }, { $set: { isDefault: false } });
  target.isDefault = true;
  await target.save();

  const docs = await syncUserAddressesSnapshot(req.user._id);
  return sendSuccess(res, {
    message: 'Default address updated successfully',
    data: docs,
  });
});
