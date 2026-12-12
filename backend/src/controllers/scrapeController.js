import pythonExecutor from '../services/pythonExecutor.js';
import jobService from '../services/jobService.js';
import {
  optionalLocation,
  parseMaxPages,
  requireKeyword,
  safeLogText,
} from '../utils/validation.js';

class ScrapeController {
  /**
   * Helper to handle the common save logic
   */
  async _handleScrapeAndSave(source, keyword, location, maxPages = 1) {
    const resolvedLocation = location || 'India';

    const jobs =
      source === 'linkedin'
        ? await pythonExecutor.scrapeLinkedIn(keyword, resolvedLocation, maxPages)
        : await pythonExecutor.scrapeNaukri(keyword, resolvedLocation, maxPages);

    return jobService.saveJobs(jobs, source);
  }

  _parseBody(req) {
    const body = req.body || {};
    return {
      keyword: requireKeyword(body.keyword),
      location: optionalLocation(body.location),
      maxPages: parseMaxPages(body.maxPages),
    };
  }

  async scrapeLinkedIn(req, res, next) {
    try {
      const { keyword, location, maxPages } = this._parseBody(req);

      console.log(
        `Starting LinkedIn scrape: ${safeLogText(keyword)} in ${safeLogText(location || 'India')}`,
      );
      const saveResults = await this._handleScrapeAndSave(
        'linkedin',
        keyword,
        location,
        maxPages,
      );

      res.status(200).json({
        success: true,
        message: 'LinkedIn sync complete',
        count: saveResults.saved,
        data: saveResults,
      });
    } catch (error) {
      next(error);
    }
  }

  async scrapeNaukri(req, res, next) {
    try {
      const { keyword, location, maxPages } = this._parseBody(req);

      console.log(
        `Starting Naukri scrape: ${safeLogText(keyword)} in ${safeLogText(location || 'India')}`,
      );
      const saveResults = await this._handleScrapeAndSave(
        'naukri',
        keyword,
        location,
        maxPages,
      );

      res.status(200).json({
        success: true,
        message: 'Naukri sync complete',
        count: saveResults.saved,
        data: saveResults,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Scrape from all sources IN PARALLEL
   */
  async scrapeAll(req, res, next) {
    try {
      const { keyword, location, maxPages } = this._parseBody(req);

      console.log(
        `Multi-source scrape started: ${safeLogText(keyword)} @ ${safeLogText(location || 'India')}`,
      );

      const results = await Promise.allSettled([
        this._handleScrapeAndSave('linkedin', keyword, location, maxPages),
        this._handleScrapeAndSave('naukri', keyword, location, maxPages),
      ]);

      results.forEach((result, index) => {
        if (result.status === 'rejected') {
          const source = index === 0 ? 'LinkedIn' : 'Naukri';
          console.error(`${source} scrape failed:`, result.reason?.message);
        }
      });

      const responseData = {
        linkedin:
          results[0].status === 'fulfilled'
            ? results[0].value
            : { error: 'Scrape failed' },
        naukri:
          results[1].status === 'fulfilled'
            ? results[1].value
            : { error: 'Scrape failed' },
      };

      res.status(200).json({
        success: true,
        data: responseData,
      });
    } catch (error) {
      next(error);
    }
  }
}

export default new ScrapeController();
