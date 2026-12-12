import { Router } from 'express';
import scrapeController from '../controllers/scrapeController.js';
import { scrapeLimiter } from '../middleware/rateLimiters.js';

const router = Router();

// POST /api/scrape/linkedin - Scrape LinkedIn
router.post(
  '/linkedin',
  scrapeLimiter,
  scrapeController.scrapeLinkedIn.bind(scrapeController),
);

// POST /api/scrape/naukri - Scrape Naukri
router.post(
  '/naukri',
  scrapeLimiter,
  scrapeController.scrapeNaukri.bind(scrapeController),
);

// POST /api/scrape/all - Scrape all sources
router.post(
  '/all',
  scrapeLimiter,
  scrapeController.scrapeAll.bind(scrapeController),
);

// GET /api/scrape/status/:runId - Poll an async scrape run
router.get(
  '/status/:runId',
  scrapeController.getScrapeStatus.bind(scrapeController),
);

export default router;
