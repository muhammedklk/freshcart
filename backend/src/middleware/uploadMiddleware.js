import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { ApiError } from '../utils/ApiError.js';

const ALLOWED_MIME = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const ALLOWED_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp']);
// Keep safely within Vercel Serverless 4.5 MB request body limit while supporting crisp catalog images
export const MAX_FILE_SIZE = 4 * 1024 * 1024; // 4 MB

const storage = multer.memoryStorage();

function fileFilter(_req, file, cb) {
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (!ALLOWED_MIME.has(file.mimetype) || !ALLOWED_EXT.has(ext)) {
    return cb(new ApiError(400, 'Invalid image format. Only JPG, JPEG, PNG, and WEBP images are allowed.'));
  }
  return cb(null, true);
}

export const uploadImage = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: MAX_FILE_SIZE,
    files: 5,
  },
});

export function verifyImageSignature(input) {
  let buf;
  if (Buffer.isBuffer(input)) {
    buf = input.subarray(0, 12);
  } else if (typeof input === 'string') {
    const fd = fs.openSync(input, 'r');
    try {
      buf = Buffer.alloc(12);
      fs.readSync(fd, buf, 0, 12, 0);
    } finally {
      fs.closeSync(fd);
    }
  } else {
    return false;
  }

  if (!buf || buf.length < 12) return false;
  // JPEG FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return true;
  // PNG 89 50 4E 47
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return true;
  // WEBP RIFF....WEBP
  if (buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') return true;
  return false;
}

