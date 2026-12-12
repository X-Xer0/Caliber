import profileService from '../services/profileService.js';

class ProfileController {
  async getProfile(req, res, next) {
    try {
      const dashboard = await profileService.getDashboard(req.user.id);

      res.status(200).json({
        success: true,
        data: {
          profile: dashboard.profile,
          hasProfile: dashboard.hasProfile,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async updatePreferences(req, res, next) {
    try {
      const profile = await profileService.updatePreferences(req.user.id, req.body);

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
      const limit = Number.parseInt(req.query.limit, 10) || 20;
      const recommendations = await profileService.getRecommendations(req.user.id, {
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
      const dashboard = await profileService.getDashboard(req.user.id);

      res.status(200).json({
        success: true,
        data: dashboard,
      });
    } catch (error) {
      next(error);
    }
  }

  async updateInteraction(req, res, next) {
    try {
      const result = await profileService.recordInteraction(req.user.id, req.body);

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
