import { Router } from 'express';
import {
  cancelOrder,
  createOrder,
  getOrderById,
  listMyOrders,
  submitReturnRequest,
  trackOrder,
} from '../controllers/orderController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { checkoutLimiter } from '../middleware/rateLimitMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import { cancelOrderSchema, createOrderSchema, returnRequestSchema } from '../validators/orderValidator.js';

const router = Router();

router.use(authenticate);
router.get('/', listMyOrders);
router.post('/', checkoutLimiter, validate(createOrderSchema), createOrder);
router.get('/:orderId', getOrderById);
router.get('/:orderId/track', trackOrder);
router.patch('/:orderId/cancel', validate(cancelOrderSchema), cancelOrder);
router.post('/:orderId/return', validate(returnRequestSchema), submitReturnRequest);

export default router;
