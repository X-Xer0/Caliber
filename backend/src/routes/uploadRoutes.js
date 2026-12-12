import { Router } from 'express';
import { randomUUID } from 'crypto';
import multer from 'multer';
import uploadController from '../controllers/uploadController.js';
import { uploadLimiter } from '../middleware/rateLimiters.js';
import { ensureUploadsDir, uploadsDir } from '../config/paths.js';

const router = Router();
ensureUploadsDir();

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadsDir),
  // Server-generated names only; the client filename never reaches disk.
  filename: (req, file, cb) => cb(null, `${randomUUID()}.pdf`),
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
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
