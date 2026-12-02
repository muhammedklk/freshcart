import { Router } from 'express';
import { deactivateAccount, getProfile, updateProfile, updateSettings } from '../controllers/userController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import { updateProfileSchema } from '../validators/userValidator.js';

const router = Router();

router.use(authenticate);
router.get('/profile', getProfile);
router.put('/profile', validate(updateProfileSchema), updateProfile);
router.put('/', validate(updateProfileSchema), updateProfile);
router.put('/settings', updateSettings);
router.patch('/status', deactivateAccount);

export default router;
