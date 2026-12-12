import profileService from '../services/profileService.js';

class ProfileController {
  async getProfile(req, res, next) {
    try {
      const { profile, hasProfile } = await profileService.getProfileInfo();

      res.status(200).json({
        success: true,
        data: {
          profile,
          hasProfile,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async updatePreferences(req, res, next) {
    try {
      const profile = await profileService.updatePreferences(req.body || {});

      res.status(200).json({
        success: true,
        message: 'Preferences updated successfully',
        data: { profile },
      });
    } catch (error) {
      next(error);
    }
  }

  async getRecommendations(req, res, next) {
    try {
      const parsed = Number.parseInt(req.query.limit, 10);
      const limit = Number.isFinite(parsed)
        ? Math.min(100, Math.max(1, parsed))
        : 20;
      const recommendations = await profileService.getRecommendations({
        limit,
      });

      res.status(200).json({
        success: true,
        data: {
          recommendations,
          total: recommendations.length,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async getDashboard(req, res, next) {
    try {
      const dashboard = await profileService.getDashboard();

      res.status(200).json({
        success: true,
        data: dashboard,
      });
    } catch (error) {
      next(error);
    }
  }

  async getSaved(req, res, next) {
    try {
      const library = await profileService.getSavedLibrary();

      res.status(200).json({
        success: true,
        data: library,
      });
    } catch (error) {
      next(error);
    }
  }

  async updateInteraction(req, res, next) {
    try {
      const result = await profileService.recordInteraction(req.body || {});

      res.status(200).json({
        success: true,
        message: 'Interaction updated successfully',
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }
}

export default new ProfileController();
