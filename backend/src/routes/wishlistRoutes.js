import { Router } from 'express';
import {
  addWishlistItem,
  clearWishlist,
  getWishlist,
  moveWishlistItemToCart,
  removeWishlistItem,
  replaceWishlist,
} from '../controllers/wishlistController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import { replaceWishlistSchema } from '../validators/cartValidator.js';

const router = Router();

router.use(authenticate);
router.get('/', getWishlist);
router.put('/', validate(replaceWishlistSchema), replaceWishlist);
router.post('/:productId', addWishlistItem);
router.post('/move-to-cart/:productId', moveWishlistItemToCart);
router.delete('/:productId', removeWishlistItem);
router.delete('/', clearWishlist);

export default router;

