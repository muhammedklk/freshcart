import { Router } from 'express';
import { getCategoryBySlug, getProductsByCategory, listCategories } from '../controllers/categoryController.js';

const router = Router();

router.get('/', listCategories);
router.get('/:slug/products', getProductsByCategory);
router.get('/:slug', getCategoryBySlug);

export default router;

