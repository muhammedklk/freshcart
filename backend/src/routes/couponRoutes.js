import { Router } from 'express';
import { applyCoupon, listPublicCoupons, validateCoupon } from '../controllers/couponController.js';
import { authenticate, optionalAuth } from '../middleware/authMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import { validateCouponSchema } from '../validators/catalogValidator.js';

const router = Router();

router.get('/', listPublicCoupons);
router.post('/validate', optionalAuth, validate(validateCouponSchema), validateCoupon);
router.post('/apply', authenticate, validate(validateCouponSchema), applyCoupon);

export default router;
