import { Router } from 'express';
import profileController from '../controllers/profileController.js';
import { mutationLimiter } from '../middleware/rateLimiters.js';

const router = Router();

router.get('/', profileController.getProfile.bind(profileController));
router.put(
  '/preferences',
  mutationLimiter,
  profileController.updatePreferences.bind(profileController),
);
router.get(
  '/recommendations',
  profileController.getRecommendations.bind(profileController),
);
router.get('/dashboard', profileController.getDashboard.bind(profileController));
router.get('/saved', profileController.getSaved.bind(profileController));
router.post(
  '/interactions',
  mutationLimiter,
  profileController.updateInteraction.bind(profileController),
);

export default router;
