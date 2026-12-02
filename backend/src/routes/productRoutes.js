import { Router } from 'express';
import {
  getBestsellerProducts,
  getFeaturedProducts,
  getNewArrivals,
  getProductAvailability,
  getProductById,
  getProductBySlug,
  getRelatedProducts,
  listProducts,
} from '../controllers/productController.js';

const router = Router();

router.get('/', listProducts);
router.get('/featured', getFeaturedProducts);
router.get('/bestsellers', getBestsellerProducts);
router.get('/new-arrivals', getNewArrivals);
router.get('/slug/:slug', getProductBySlug);
router.get('/:idOrSlug/related', getRelatedProducts);
router.get('/:idOrSlug/availability', getProductAvailability);
router.get('/:idOrSlug', getProductById);

export default router;

