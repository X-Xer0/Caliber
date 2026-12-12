import jobService from '../services/jobService.js';
import {
  parseDaysOld,
  parseLimit,
  parsePage,
  parseSalaryRange,
  stringQuery,
} from '../utils/validation.js';

class JobController {
  /**
   * Get all jobs with filters and pagination
   */
  async getJobs(req, res, next) {
    try {
      const rawSource = stringQuery(req.query.source, 'source');
      const filters = {
        source: rawSource && rawSource !== 'all' ? rawSource : undefined,
        company: stringQuery(req.query.company, 'company'),
        location: stringQuery(req.query.location, 'location'),
        roleFamily: stringQuery(req.query.roleFamily, 'roleFamily'),
        remoteType: stringQuery(req.query.remoteType, 'remoteType'),
        employmentType: stringQuery(req.query.employmentType, 'employmentType'),
        seniority: stringQuery(req.query.seniority, 'seniority'),
        search: stringQuery(req.query.search, 'search'),
        salaryMin: parseSalaryRange(
          stringQuery(req.query.salaryMin, 'salaryMin'),
          'salaryMin',
        ),
        salaryMax: parseSalaryRange(
          stringQuery(req.query.salaryMax, 'salaryMax'),
          'salaryMax',
        ),
      };

      const options = {
        page: parsePage(req.query.page),
        limit: parseLimit(req.query.limit, 60),
        sortBy: stringQuery(req.query.sortBy, 'sortBy') || 'scrapedAt',
        sortOrder: stringQuery(req.query.sortOrder, 'sortOrder') || 'desc',
      };

      const result = await jobService.getJobs(filters, options);

      res.status(200).json({
        success: true,
        data: {
          jobs: result.jobs,
          pagination: result.pagination,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get single job by ID
   */
  async getJobById(req, res, next) {
    try {
      const job = await jobService.getJobById(req.params.id);

      if (!job) {
        return res.status(404).json({
          success: false,
          message: 'Job not found',
          error: 'Job not found',
        });
      }

      res.status(200).json({
        success: true,
        data: job,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get job statistics
   */
  async getStats(req, res, next) {
    try {
      const stats = await jobService.getStats();

      res.status(200).json({
        success: true,
        data: stats,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Delete old jobs
   */
  async deleteOldJobs(req, res, next) {
    try {
      const daysOld = parseDaysOld(req.query.daysOld);
      const deletedCount = await jobService.deleteOldJobs(daysOld);

      res.status(200).json({
        success: true,
        message: `Deleted ${deletedCount} jobs older than ${daysOld} days`,
        data: { deletedCount },
      });
    } catch (error) {
      next(error);
    }
  }
}

export default new JobController();
