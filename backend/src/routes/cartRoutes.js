import { Router } from 'express';
import {
  addCartItem,
  applyCartCoupon,
  clearCart,
  getCart,
  removeCartCoupon,
  removeCartItem,
  replaceCart,
  updateCartItem,
} from '../controllers/cartController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import { addCartItemSchema, replaceCartSchema, updateCartItemSchema } from '../validators/cartValidator.js';

const router = Router();

router.use(authenticate);
router.get('/', getCart);
router.put('/', validate(replaceCartSchema), replaceCart);
router.post('/items', validate(addCartItemSchema), addCartItem);
router.patch('/items/:itemKey', validate(updateCartItemSchema), updateCartItem);
router.delete('/items/:itemKey', removeCartItem);
router.post('/coupon', applyCartCoupon);
router.delete('/coupon', removeCartCoupon);
router.delete('/', clearCart);

export default router;
