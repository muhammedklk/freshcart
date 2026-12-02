import { Router } from 'express';
import { createProductReview, deleteReview, listProductReviews, updateReview } from '../controllers/reviewController.js';
import { authenticate, optionalAuth } from '../middleware/authMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import { reviewSchema, updateReviewSchema } from '../validators/catalogValidator.js';

const router = Router();

router.put('/item/:reviewId', authenticate, validate(updateReviewSchema), updateReview);
router.delete('/item/:reviewId', authenticate, deleteReview);
router.get('/:productId', listProductReviews);
router.post('/:productId', optionalAuth, validate(reviewSchema), createProductReview);

export default router;
