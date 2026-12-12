import Job from '../models/jobs.js';
import AppError from '../utils/appError.js';
import sidecarExecutor from './sidecarExecutor.js';

const SOURCE_VALUES = new Set([
  'linkedin',
  'naukri',
  'indeed',
  'internshala',
  'company_portal',
  'unknown',
]);
const REMOTE_VALUES = new Set(['remote', 'hybrid', 'onsite', 'unknown']);
const EMPLOYMENT_VALUES = new Set([
  'internship',
  'full_time',
  'part_time',
  'contract',
  'unknown',
]);
const SENIORITY_VALUES = new Set([
  'internship',
  'entry',
  'junior',
  'mid',
  'senior',
  'unknown',
]);

function enumFilter(value, allowed, name) {
  if (value === undefined) return undefined;
  if (typeof value !== 'string' || !allowed.has(value)) {
    throw new AppError(`Invalid ${name} filter`, 400);
  }
  return value;
}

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

    // Normalization lives in the Rust sidecar (required; see README
    // build steps). sidecarExecutor throws a clear error when missing.
    const mappedJobs = await sidecarExecutor.normalizeJobs(
      jobs,
      source,
      new Date().toISOString(),
    );

    const bulkOps = [];
    for (const mapped of mappedJobs) {
      try {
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

    const source = enumFilter(filters.source, SOURCE_VALUES, 'source');
    if (source) query.source = source;
    if (filters.company) {
      if (typeof filters.company !== 'string') throw new AppError('Invalid company filter', 400);
      query.company = buildRegex(filters.company);
    }
    if (filters.location) {
      if (typeof filters.location !== 'string') throw new AppError('Invalid location filter', 400);
      query.location = buildRegex(filters.location);
    }
    if (filters.roleFamily) {
      if (typeof filters.roleFamily !== 'string') throw new AppError('Invalid roleFamily filter', 400);
      query.roleFamily = filters.roleFamily;
    }
    const remoteType = enumFilter(filters.remoteType, REMOTE_VALUES, 'remoteType');
    if (remoteType) query.remoteType = remoteType;
    const employmentType = enumFilter(filters.employmentType, EMPLOYMENT_VALUES, 'employmentType');
    if (employmentType) query.employmentType = employmentType;
    const seniority = enumFilter(filters.seniority, SENIORITY_VALUES, 'seniority');
    if (seniority) query.seniority = seniority;
    // Salary overlap: keep jobs whose [salaryMin, salaryMax] intersects
    // the requested range. Undisclosed salaries (null) never match.
    if (filters.salaryMin !== undefined) {
      if (typeof filters.salaryMin !== 'number' || filters.salaryMin < 0) {
        throw new AppError('Invalid salaryMin filter', 400);
      }
      query.salaryMax = { $gte: filters.salaryMin };
    }
    if (filters.salaryMax !== undefined) {
      if (typeof filters.salaryMax !== 'number' || filters.salaryMax < 0) {
        throw new AppError('Invalid salaryMax filter', 400);
      }
      query.salaryMin = { $lte: filters.salaryMax };
    }

    // Smart search across Title, Company, and Location
    if (filters.search) {
      if (typeof filters.search !== 'string') throw new AppError('Invalid search filter', 400);
      const searchRegex = buildRegex(filters.search);
      query.$or = [
        { title: searchRegex },
        { company: searchRegex },
        { location: searchRegex },
        { description: searchRegex },
      ];
    }

    const safeLimit = Math.max(1, Math.min(limit, 200));
    const safePage = Math.max(1, page);
    const safeSortBy = allowedSortFields.has(sortBy) ? sortBy : 'scrapedAt';
    const skip = (safePage - 1) * safeLimit;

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
        page: safePage,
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
