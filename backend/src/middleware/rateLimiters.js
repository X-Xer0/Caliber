import rateLimit from 'express-rate-limit';

function positiveInt(value, fallback) {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

const windowMs = positiveInt(
  process.env.RATE_LIMIT_WINDOW_MS,
  15 * 60 * 1000,
);

function makeLimiter(max, message) {
  return rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      message,
    },
  });
}

// Single-user localhost limits: generous for interactive use, still bounded
// so a runaway loop cannot spawn scrapers or fill the disk without pause.
export const scrapeLimiter = makeLimiter(
  positiveInt(process.env.RATE_LIMIT_SCRAPE_MAX, 20),
  'Too many scrape requests. Please try again soon.',
);

export const uploadLimiter = makeLimiter(
  positiveInt(process.env.RATE_LIMIT_UPLOAD_MAX, 20),
  'Too many upload requests. Please try again soon.',
);

export const mutationLimiter = makeLimiter(
  positiveInt(process.env.RATE_LIMIT_MUTATION_MAX, 120),
  'Too many requests. Please try again soon.',
);
