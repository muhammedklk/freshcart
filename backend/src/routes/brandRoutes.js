import { Router } from 'express';
import { getProductsByBrand, listBrands } from '../controllers/brandController.js';

const router = Router();

router.get('/', listBrands);
router.get('/:slug/products', getProductsByBrand);

export default router;

