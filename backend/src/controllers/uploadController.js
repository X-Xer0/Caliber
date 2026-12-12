import { readFile, rm } from 'fs/promises';
import { resolve } from 'path';
import intelligenceService from '../services/intelligenceService.js';
import profileService from '../services/profileService.js';
import AppError from '../utils/appError.js';

const PDF_MAGIC = Buffer.from('%PDF-');

async function hasPdfMagic(filePath) {
  const handle = await readFile(filePath);
  return handle.subarray(0, PDF_MAGIC.length).equals(PDF_MAGIC);
}

class UploadController {
  async uploadPDF(req, res, next) {
    const filePath = req.file?.path ? resolve(req.file.path) : null;

    try {
      if (!req.file || !filePath) {
        return res.status(400).json({
          success: false,
          message: 'No file uploaded or invalid format',
        });
      }

      if (!(await hasPdfMagic(filePath))) {
        throw new AppError('Uploaded file is not a valid PDF', 400);
      }

      const analysis = await intelligenceService.analyzeResume({ filePath });

      const profile = await profileService.updateResumeProfile(
        analysis,
        req.file,
      );
      const recommendations = await profileService.getRecommendations({
        limit: 12,
      });

      return res.json({
        success: true,
        message: 'Resume analyzed successfully',
        data: {
          profile,
          parsedResume: analysis.parsed_resume,
          recommendations,
        },
      });
    } catch (error) {
      return next(error);
    } finally {
      // Resumes are processed transiently and never retained on disk.
      if (filePath) {
        await rm(filePath, { force: true }).catch(() => {});
      }
    }
  }
}

export default new UploadController();
