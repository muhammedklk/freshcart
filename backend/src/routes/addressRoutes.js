import { Router } from 'express';
import { deleteAddress, listAddresses, saveAddress, setDefaultAddress } from '../controllers/userController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import { addressSchema } from '../validators/userValidator.js';

const router = Router();

router.use(authenticate);
router.get('/', listAddresses);
router.post('/', validate(addressSchema), saveAddress);
router.put('/:id', validate(addressSchema), saveAddress);
router.patch('/:id/default', setDefaultAddress);
router.delete('/:id', deleteAddress);

export default router;

