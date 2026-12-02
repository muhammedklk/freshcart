import { deleteImageSafely, uploadImageToCloudinary } from '../services/uploadService.js';
import { ApiError } from '../utils/ApiError.js';
import { sendSuccess } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const FOLDER_BY_TYPE = {
  product: 'freshcart/products',
  category: 'freshcart/categories',
  brand: 'freshcart/brands',
  banner: 'freshcart/banners',
  profile: 'freshcart/profiles',
};

function releaseBufferedFiles(files) {
  const list = Array.isArray(files) ? files : files ? [files] : [];
  for (const f of list) {
    if (f?.buffer) f.buffer = null;
  }
}

function resolveFolder(req) {
  const type = String(req.body?.type || req.query?.type || 'product').toLowerCase();
  if (type !== 'profile' && req.user?.role !== 'admin') {
    throw new ApiError(403, 'Only administrators can upload or delete catalog, brand, category, or banner media.');
  }
  return FOLDER_BY_TYPE[type] || 'freshcart/general';
}

export const uploadSingleImage = asyncHandler(async (req, res) => {
  if (!req.file) {
    throw new ApiError(400, 'Please attach an image file under the "image" field.');
  }
  let folder;
  try {
    folder = resolveFolder(req);
  } catch (err) {
    releaseBufferedFiles(req.file);
    throw err;
  }

  const uploaded = await uploadImageToCloudinary(req.file, folder, req.user?._id || null);

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Image uploaded successfully',
    data: uploaded,
  });
});

export const uploadMultipleImages = asyncHandler(async (req, res) => {
  if (!req.files?.length) {
    throw new ApiError(400, 'Please attach one or more image files under the "images" field.');
  }
  let folder;
  try {
    folder = resolveFolder(req);
  } catch (err) {
    releaseBufferedFiles(req.files);
    throw err;
  }

  const results = await Promise.all(
    req.files.map((file) => uploadImageToCloudinary(file, folder, req.user?._id || null)),
  );

  return sendSuccess(res, {
    statusCode: 201,
    message: `${results.length} image(s) uploaded successfully`,
    data: results,
  });
});

export const replaceImage = asyncHandler(async (req, res) => {
  if (!req.file) {
    throw new ApiError(400, 'Please attach a replacement image file under the "image" field.');
  }
  let folder;
  try {
    folder = resolveFolder(req);
  } catch (err) {
    releaseBufferedFiles(req.file);
    throw err;
  }

  const uploaded = await uploadImageToCloudinary(req.file, folder, req.user?._id || null);

  let previousRemoved = false;
  const previousPublicId = req.body?.previousPublicId || '';
  const previousUrl = req.body?.previousUrl || '';
  if (previousPublicId || previousUrl) {
    try {
      await deleteImageSafely({ publicId: previousPublicId, url: previousUrl });
      previousRemoved = true;
    } catch {
      // Preserve shared asset if still referenced by another record
      previousRemoved = false;
    }
  }

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Image replaced cleanly',
    data: { ...uploaded, previousRemoved },
  });
});

export const deleteImage = asyncHandler(async (req, res) => {
  resolveFolder(req);
  const publicId = req.body?.publicId || req.query?.publicId || '';
  const url = req.body?.url || req.query?.url || '';
  const result = await deleteImageSafely({ publicId, url });
  return sendSuccess(res, {
    message: 'Image deleted safely',
    data: result,
  });
});
