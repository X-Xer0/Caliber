import Job from '../models/jobs.js';
import jobNormalizationService from './jobNormalizationService.js';

const escapeRegExp = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const buildRegex = value => new RegExp(escapeRegExp(value), 'i');
const allowedSortFields = new Set([
  'scrapedAt',
  'postedAt',
  'createdAt',
  'updatedAt',
  'title',
  'company',
  'location',
  'salaryMin',
]);

class JobService {
  /**
   * Main entry point for saving scraped data.
   * Uses BulkWrite for high performance.
   */
  async saveJobs(jobs, source) {
    const results = {
      total: jobs?.length || 0,
      inserted: 0,
      updated: 0,
      saved: 0,
      failed: 0,
    };

    if (!jobs || jobs.length === 0) return results;

    const bulkOps = [];
    for (const jobData of jobs) {
      try {
        const mapped = this.mapJobData(jobData, source);
        bulkOps.push({
          updateOne: {
            filter: { jobId: mapped.jobId, source: mapped.source },
            update: {
              $set: {
                ...mapped,
                isActive: true,
                scrapedAt: new Date(),
              },
            },
            upsert: true,
          },
        });
      } catch (error) {
        console.error(`❌ Failed to normalize ${source} job:`, error.message);
        results.failed += 1;
      }
    }

    if (!bulkOps.length) {
      return results;
    }

    try {
      const outcome = await Job.bulkWrite(bulkOps, { ordered: false });
      results.inserted = outcome.upsertedCount || 0;
      results.updated = outcome.modifiedCount || 0;
      results.saved = results.inserted + results.updated;
    } catch (error) {
      console.error(`❌ BulkWrite Error for ${source}:`, error.message);
      results.failed += bulkOps.length;
    }

    return results;
  }

  /**
   * Maps Python snake_case keys to MongoDB camelCase keys.
   * Matches your Python dict exactly.
   */
  mapJobData(jobData, source) {
    return jobNormalizationService.normalizeScrapedJob(jobData, source);
  }

  /**
   * Advanced query for the frontend
   */
  async getJobs(filters = {}, options = {}) {
    const {
      page = 1,
      limit = 60,
      sortBy = 'scrapedAt',
      sortOrder = 'desc',
    } = options;
    const query = { isActive: true };

    if (filters.source) query.source = filters.source;
    if (filters.company) query.company = buildRegex(filters.company);
    if (filters.location) query.location = buildRegex(filters.location);
    if (filters.roleFamily) query.roleFamily = filters.roleFamily;
    if (filters.remoteType) query.remoteType = filters.remoteType;
    if (filters.employmentType) query.employmentType = filters.employmentType;
    if (filters.seniority) query.seniority = filters.seniority;

    // Smart search across Title, Company, and Location
    if (filters.search) {
      const searchRegex = buildRegex(filters.search);
      query.$or = [
        { title: searchRegex },
        { company: searchRegex },
        { location: searchRegex },
        { description: searchRegex },
      ];
    }

    const safeLimit = Math.max(1, Math.min(limit, 200));
    const safeSortBy = allowedSortFields.has(sortBy) ? sortBy : 'scrapedAt';
    const skip = (page - 1) * safeLimit;

    const [jobs, total] = await Promise.all([
      Job.find(query)
        .sort({ [safeSortBy]: sortOrder === 'desc' ? -1 : 1 })
        .skip(skip)
        .limit(safeLimit)
        .lean(),
      Job.countDocuments(query),
    ]);

    return {
      jobs,
      pagination: {
        total,
        page,
        limit: safeLimit,
        pages: Math.ceil(total / safeLimit),
      },
    };
  }

  async getJobById(jobId) {
    return Job.findById(jobId).lean();
  }

  async getStats() {
    const stats = await Job.aggregate([
      { $match: { isActive: true } },
      {
        $facet: {
          counts: [{ $group: { _id: '$source', count: { $sum: 1 } } }],
          recent: [
            {
              $match: {
                scrapedAt: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
              },
            },
            { $count: 'count' },
          ],
        },
      },
    ]);

    return {
      totalActive: stats[0].counts.reduce((sum, item) => sum + item.count, 0),
      bySource: stats[0].counts.reduce(
        (acc, c) => ({ ...acc, [c._id]: c.count }),
        {},
      ),
      newInLast24h: stats[0].recent[0]?.count || 0,
    };
  }

  async deleteOldJobs(daysOld = 30) {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - daysOld);
    const result = await Job.deleteMany({ scrapedAt: { $lt: cutoff } });
    return result.deletedCount;
  }
}

export default new JobService();
