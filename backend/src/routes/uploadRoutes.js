import { Router } from 'express';
import multer from 'multer';
import uploadController from '../controllers/uploadController.js';
import { uploadLimiter } from '../middleware/rateLimiters.js';
import { ensureUploadsDir, uploadsDir } from '../config/paths.js';

const router = Router();
ensureUploadsDir();

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadsDir),
  filename: (req, file, cb) => cb(null, `${Date.now()}-${file.originalname}`),
});

const upload = multer({
  storage,
  fileFilter: (req, file, cb) => {
    file.mimetype === 'application/pdf'
      ? cb(null, true)
      : cb(new Error('Only PDFs allowed'), false);
  },
});

router.post(
  '/',
  uploadLimiter,
  upload.single('pdfFile'),
  uploadController.uploadPDF.bind(uploadController),
);

export default router;
