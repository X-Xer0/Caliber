import intelligenceService from '../services/intelligenceService.js';
import profileService from '../services/profileService.js';
import { resolve } from 'path';

class UploadController {
  async uploadPDF(req, res, next) {
    try {
      if (!req.file) {
        return res.status(400).json({
          message: 'No file uploaded or invalid format',
        });
      }

      const analysis = await intelligenceService.analyzeResume({
        userId: req.user.id,
        filePath: resolve(req.file.path),
      });

      const profile = await profileService.updateResumeProfile(
        req.user.id,
        analysis,
        req.file,
      );
      const recommendations = await profileService.getRecommendations(req.user.id, {
        limit: 12,
      });

      res.json({
        success: true,
        message: 'Resume analyzed successfully',
        data: {
          filename: req.file.filename,
          profile,
          parsedResume: analysis.parsed_resume,
          recommendations,
        },
      });
    } catch (error) {
      next(error);
    }
  }
}

export default new UploadController();
