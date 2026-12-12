import pythonExecutor from '../services/pythonExecutor.js';
import jobService from '../services/jobService.js';

class ScrapeController {
  /**
   * Helper to handle the common save logic
   */
  async _handleScrapeAndSave(source, keyword, location, maxPages = 1) {
    const resolvedLocation = location || 'India';

    // 1. Execute the specific python script
    const jobs =
      source === 'linkedin'
        ? await pythonExecutor.scrapeLinkedIn(keyword, resolvedLocation, maxPages)
        : await pythonExecutor.scrapeNaukri(keyword, resolvedLocation);

    // 2. Save and return results
    return await jobService.saveJobs(jobs, source);
  }

  async scrapeLinkedIn(req, res, next) {
    try {
      const { keyword, location, maxPages = 1 } = req.body;
      if (!keyword) throw new Error('Keyword is required');

      console.log(`🔍 Starting LinkedIn scrape: ${keyword} in ${location || 'India'}`);
      const saveResults = await this._handleScrapeAndSave(
        'linkedin',
        keyword,
        location,
        maxPages,
      );

      res
        .status(200)
        .json({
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
      const { keyword, location } = req.body;
      if (!keyword) throw new Error('Keyword is required');

      console.log(`🔍 Starting Naukri scrape: ${keyword} in ${location || 'India'}`);
      const saveResults = await this._handleScrapeAndSave(
        'naukri',
        keyword,
        location,
      );

      res
        .status(200)
        .json({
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
      const { keyword, location, maxPages = 1 } = req.body;
      if (!keyword) {
        return res
          .status(400)
          .json({ success: false, error: 'Keyword is required' });
      }

      console.log(
        `🚀 Multi-source scrape started: ${keyword} @ ${location || 'India'}`,
      );

      // Promise.allSettled runs them at the same time and doesn't crash if one fails
      const results = await Promise.allSettled([
        this._handleScrapeAndSave('linkedin', keyword, location, maxPages),
        this._handleScrapeAndSave('naukri', keyword, location),
      ]);

      const responseData = {
        linkedin:
          results[0].status === 'fulfilled'
            ? results[0].value
            : { error: results[0].reason?.message || 'LinkedIn scrape failed' },
        naukri:
          results[1].status === 'fulfilled'
            ? results[1].value
            : { error: results[1].reason?.message || 'Naukri scrape failed' },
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
