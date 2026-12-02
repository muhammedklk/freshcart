import { Router } from 'express';
import {
  createGatewayOrder,
  getOrderPaymentDetails,
  listPaymentHistory,
  paymentWebhook,
  refundOrderPayment,
  verifyPayment,
} from '../controllers/paymentController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { requirePermission, requireRole } from '../middleware/roleMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import { createPaymentOrderSchema, refundPaymentSchema, verifyPaymentSchema } from '../validators/orderValidator.js';

const router = Router();

router.post('/webhook', paymentWebhook);
router.get('/history', authenticate, listPaymentHistory);
router.get('/:orderId', authenticate, getOrderPaymentDetails);
router.post('/create-order', authenticate, validate(createPaymentOrderSchema), createGatewayOrder);
router.post('/verify', authenticate, validate(verifyPaymentSchema), verifyPayment);
router.post('/:orderId/refund', authenticate, requireRole('admin'), requirePermission('finance', 'orders'), validate(refundPaymentSchema), refundOrderPayment);

export default router;
