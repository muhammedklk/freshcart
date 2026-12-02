import fs from 'node:fs/promises';
import { cloudinary } from '../config/cloudinary.js';
import { env, isCloudinaryConfigured } from '../config/env.js';
import { verifyImageSignature } from '../middleware/uploadMiddleware.js';
import { Banner } from '../models/Banner.js';
import { Brand } from '../models/Brand.js';
import { Category } from '../models/Category.js';
import { MediaAsset } from '../models/MediaAsset.js';
import { Product } from '../models/Product.js';
import { User } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';

function ensureCloudinaryConfigured() {
  if (!isCloudinaryConfigured()) {
    throw new ApiError(
      503,
      'Cloudinary image storage is not configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET.',
    );
  }
  cloudinary.config({
    cloud_name: env.cloudinary.cloudName,
    api_key: env.cloudinary.apiKey,
    api_secret: env.cloudinary.apiSecret,
    secure: true,
  });
}

function uploadBufferToCloudinary(buffer, folder) {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder,
        resource_type: 'image',
        overwrite: false,
        unique_filename: true,
      },
      (err, result) => {
        if (err) return reject(err);
        return resolve(result);
      },
    );
    stream.end(buffer);
  });
}

export async function countImageReferences(imageUrl) {
  if (!imageUrl) return 0;
  const [prodCount, catCount, brandCount, bannerCount, userCount] = await Promise.all([
    Product.countDocuments({ $or: [{ image: imageUrl }, { images: imageUrl }] }),
    Category.countDocuments({ image: imageUrl }),
    Brand.countDocuments({ logo: imageUrl }),
    Banner.countDocuments({ image: imageUrl }),
    User.countDocuments({ profileImage: imageUrl }),
  ]);
  return prodCount + catCount + brandCount + bannerCount + userCount;
}

export async function uploadImageToCloudinary(file, folder = 'freshcart/general', uploadedBy = null) {
  const buffer = file?.buffer || (file?.path ? await fs.readFile(file.path).catch(() => null) : null);
  if (!buffer?.length) {
    throw new ApiError(400, 'No image file provided.');
  }

  try {
    const validSignature = verifyImageSignature(buffer);
    if (!validSignature) {
      throw new ApiError(400, 'File content does not match a valid JPG, PNG, or WEBP image.');
    }

    ensureCloudinaryConfigured();
    const uploaded = await uploadBufferToCloudinary(buffer, folder);

    await MediaAsset.create({
      publicId: uploaded.public_id,
      url: uploaded.secure_url,
      folder,
      provider: 'cloudinary',
      format: uploaded.format || '',
      bytes: uploaded.bytes || 0,
      width: uploaded.width || 0,
      height: uploaded.height || 0,
      uploadedBy,
    });

    return {
      url: uploaded.secure_url,
      publicId: uploaded.public_id,
      format: uploaded.format,
      width: uploaded.width,
      height: uploaded.height,
      bytes: uploaded.bytes,
      provider: 'cloudinary',
    };
  } finally {
    if (file?.path) {
      await fs.unlink(file.path).catch(() => {});
    }
    if (file?.buffer) {
      file.buffer = null;
    }
  }
}

/**
 * Deletes a Cloudinary media asset only if no Product, Category, Brand, Banner, or User still references its URL.
 */
export async function deleteImageSafely({ publicId = '', url = '' }) {
  const asset = publicId
    ? await MediaAsset.findOne({ publicId })
    : url
      ? await MediaAsset.findOne({ url })
      : null;

  const targetUrl = asset?.url || url;
  const targetPublicId = asset?.publicId || publicId;

  if (!targetPublicId && !targetUrl) {
    throw new ApiError(400, 'Provide a publicId or image url to delete.');
  }

  const refCount = targetUrl ? await countImageReferences(targetUrl) : 0;
  if (refCount > 0) {
    throw new ApiError(
      409,
      `Cannot delete image: it is still referenced by ${refCount} catalog or profile record(s).`,
    );
  }

  if (targetPublicId && isCloudinaryConfigured()) {
    await cloudinary.uploader.destroy(targetPublicId, { resource_type: 'image' });
  }

  if (asset) {
    await MediaAsset.deleteOne({ _id: asset._id });
  }

  return { deleted: true, publicId: targetPublicId, url: targetUrl };
}

export async function cleanupOrphanedMedia() {
  const assets = await MediaAsset.find().sort({ createdAt: -1 }).limit(200);
  const removed = [];
  for (const asset of assets) {
    const refs = await countImageReferences(asset.url);
    if (refs === 0) {
      if (isCloudinaryConfigured()) {
        await cloudinary.uploader.destroy(asset.publicId, { resource_type: 'image' }).catch(() => {});
      }
      await MediaAsset.deleteOne({ _id: asset._id });
      removed.push(asset.publicId);
    }
  }
  return { scanned: assets.length, removedCount: removed.length, removedPublicIds: removed };
}
