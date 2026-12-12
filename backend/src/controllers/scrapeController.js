import { randomUUID } from 'crypto';
import pythonExecutor from '../services/pythonExecutor.js';
import jobService from '../services/jobService.js';
import {
  optionalLocation,
  parseMaxPages,
  requireKeyword,
  safeLogText,
} from '../utils/validation.js';

// In-process async runs (single-user localhost; one at a time). Poll
// GET /api/scrape/status/:runId. State is intentionally ephemeral.
const scrapeRuns = new Map();
const MAX_RETAINED_RUNS = 20;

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

  async _executeRun(run, sources, { keyword, location, maxPages }) {
    try {
      const settled = await Promise.allSettled(
        sources.map(source =>
          this._handleScrapeAndSave(source, keyword, location, maxPages),
        ),
      );
      const results = {};
      settled.forEach((result, index) => {
        if (result.status === 'fulfilled') {
          results[sources[index]] = result.value;
        } else {
          console.error(`${sources[index]} scrape failed:`, result.reason?.message);
          results[sources[index]] = { error: 'Scrape failed' };
        }
      });
      run.results = results;
      run.status = settled.some(result => result.status === 'fulfilled')
        ? 'done'
        : 'failed';
    } catch (error) {
      console.error('Async scrape run crashed:', error.message);
      run.status = 'failed';
      run.error = 'Scrape failed';
    } finally {
      run.finishedAt = new Date().toISOString();
    }
  }

  _startAsyncRun(req, res, next, sources) {
    try {
      const parsed = this._parseBody(req);

      const running = [...scrapeRuns.values()].find(
        run => run.status === 'running',
      );
      if (running) {
        return res.status(409).json({
          success: false,
          message: 'A scrape is already running',
          data: { runId: running.runId, status: running.status },
        });
      }

      const run = {
        runId: randomUUID(),
        status: 'running',
        sources,
        startedAt: new Date().toISOString(),
        finishedAt: null,
        results: null,
        error: null,
      };
      scrapeRuns.set(run.runId, run);
      while (scrapeRuns.size > MAX_RETAINED_RUNS) {
        const oldest = scrapeRuns.keys().next().value;
        scrapeRuns.delete(oldest);
      }

      console.log(
        `Async scrape ${run.runId} started: ${safeLogText(parsed.keyword)}`,
      );
      this._executeRun(run, sources, parsed);

      return res.status(202).json({
        success: true,
        message: 'Scrape started',
        data: { runId: run.runId, status: run.status },
      });
    } catch (error) {
      return next(error);
    }
  }

  async getScrapeStatus(req, res) {
    const run = scrapeRuns.get(req.params.runId);
    if (!run) {
      return res.status(404).json({
        success: false,
        message: 'Scrape run not found',
      });
    }
    return res.status(200).json({
      success: true,
      data: {
        runId: run.runId,
        status: run.status,
        sources: run.sources,
        startedAt: run.startedAt,
        finishedAt: run.finishedAt,
        results: run.results,
        error: run.error,
      },
    });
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
    if (req.body?.async === true) {
      return this._startAsyncRun(req, res, next, ['linkedin']);
    }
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
    if (req.body?.async === true) {
      return this._startAsyncRun(req, res, next, ['naukri']);
    }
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
    if (req.body?.async === true) {
      return this._startAsyncRun(req, res, next, ['linkedin', 'naukri']);
    }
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
