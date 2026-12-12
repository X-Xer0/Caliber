import { Router } from 'express';
import profileController from '../controllers/profileController.js';
import requireAuth from '../middleware/requireAuth.js';

const router = Router();

router.use(requireAuth);

router.get('/', profileController.getProfile.bind(profileController));
router.put(
  '/preferences',
  profileController.updatePreferences.bind(profileController),
);
router.get(
  '/recommendations',
  profileController.getRecommendations.bind(profileController),
);
router.get('/dashboard', profileController.getDashboard.bind(profileController));
router.post(
  '/interactions',
  profileController.updateInteraction.bind(profileController),
);

export default router;
