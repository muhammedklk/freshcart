import { Router } from 'express';
import { checkDelivery, getPublicDeliveryConfig } from '../controllers/deliveryController.js';

const router = Router();

router.get('/', getPublicDeliveryConfig);
router.get('/check', checkDelivery);
router.get('/settings', getPublicDeliveryConfig);

export default router;

