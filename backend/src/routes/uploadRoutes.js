import { Router } from 'express';
import { deleteImage, replaceImage, uploadMultipleImages, uploadSingleImage } from '../controllers/uploadController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { uploadImage } from '../middleware/uploadMiddleware.js';

const router = Router();

router.use(authenticate);
router.post('/single', uploadImage.single('image'), uploadSingleImage);
router.post('/multiple', uploadImage.array('images', 5), uploadMultipleImages);
router.post('/replace', uploadImage.single('image'), replaceImage);
router.delete('/', deleteImage);

export default router;
