import { Banner } from '../models/Banner.js';
import { sendSuccess } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const listBanners = asyncHandler(async (_req, res) => {
  const now = new Date();
  const banners = await Banner.find({
    active: true,
    $and: [
      { $or: [{ startDate: null }, { startDate: { $exists: false } }, { startDate: { $lte: now } }] },
      { $or: [{ endDate: null }, { endDate: { $exists: false } }, { endDate: { $gte: now } }] },
    ],
  }).sort({ displayOrder: 1 });
  return sendSuccess(res, {
    message: 'Banners fetched successfully',
    data: banners,
  });
});
