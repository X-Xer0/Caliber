import Job from '../models/jobs.js';
import LocalProfile, {
  LOCAL_PROFILE_KEY,
  getLocalProfileDocument,
} from '../models/localProfile.js';
import AppError from '../utils/appError.js';
import intelligenceService from './intelligenceService.js';
import jobNormalizationService from './taxonomyFamilies.js';

const interactionFieldMap = {
  viewed: 'activity.viewedJobIds',
  saved: 'activity.savedJobIds',
  applied: 'activity.appliedJobIds',
};

const interactionWeights = {
  viewed: 0.3,
  saved: 0.7,
  applied: 1,
};

const uniqueStrings = values =>
  [...new Set((values || []).map(value => String(value || '').trim()).filter(Boolean))];

const topKeys = (input, limit = 5) =>
  Object.entries(input || {})
    .sort((left, right) => right[1] - left[1])
    .slice(0, limit)
    .map(([key]) => key);

class ProfileService {
  async getLocalProfile() {
    return getLocalProfileDocument();
  }

  hasStoredProfile(localProfile = {}) {
    const profile = localProfile.profile || {};
    return Boolean(
      profile.resumeUploadedAt ||
        (profile.skills || []).length ||
        (profile.preferredRoles || []).length ||
        (profile.preferredRoleFamilies || []).length ||
        (localProfile.activity?.savedJobIds || []).length ||
        (localProfile.activity?.viewedJobIds || []).length ||
        (localProfile.activity?.appliedJobIds || []).length,
    );
  }

  async getProfileInfo() {
    const localProfile = await this.getLocalProfile();
    const recommendationProfile =
      await this.buildRecommendationProfile(localProfile);
    return {
      profile: this.serializeProfile(localProfile),
      hasProfile: this.hasRecommendationProfile(recommendationProfile),
    };
  }

  mapEngineProfile(userProfile = {}) {
    const preferredRoles = uniqueStrings(userProfile.preferred_roles);
    const preferredRoleFamilies = uniqueStrings(
      userProfile.preferred_role_families,
    );

    return {
      preferredRoles,
      preferredRoleFamilies:
        preferredRoleFamilies.length > 0 || preferredRoles.length === 0
          ? preferredRoleFamilies
          : jobNormalizationService.getRoleFamiliesForRoles(preferredRoles),
      skills: uniqueStrings(userProfile.skills),
      preferredLocations: uniqueStrings(userProfile.preferred_locations),
      remotePreferences: uniqueStrings(userProfile.remote_preferences),
      employmentTypes: uniqueStrings(userProfile.employment_types),
      seniority: userProfile.seniority || 'unknown',
      resumeText: userProfile.resume_text || '',
    };
  }

  buildProfilePayload({ parsedResume, userProfile, file }) {
    return {
      ...this.mapEngineProfile(userProfile),
      inferredRoles: parsedResume?.inferred_roles || [],
      sections: parsedResume?.sections || {},
      extractedTextPreview: parsedResume?.extracted_text_preview || '',
      resumeFilename: file?.filename || null,
      resumeOriginalName: file?.originalname || null,
      resumeUploadedAt: new Date(),
    };
  }

  sanitizePreferenceInput(input = {}) {
    const capStrings = values =>
      uniqueStrings(values)
        .map(value => value.slice(0, 100))
        .slice(0, 50);

    const enumValues = (values, allowed, name) => {
      const capped = capStrings(values);
      const invalid = capped.filter(value => !allowed.includes(value));
      if (invalid.length) {
        throw new AppError(`Invalid ${name} value: ${invalid[0]}`, 400);
      }
      return capped;
    };

    const preferredRoles = capStrings(input.preferredRoles);
    const preferredRoleFamilies = capStrings(input.preferredRoleFamilies);
    const seniority = input.seniority || 'unknown';
    const SENIORITY_VALUES = [
      'internship',
      'entry',
      'junior',
      'mid',
      'senior',
      'unknown',
    ];
    if (typeof seniority !== 'string' || !SENIORITY_VALUES.includes(seniority)) {
      throw new AppError(`Invalid seniority value: ${String(seniority)}`, 400);
    }

    return {
      preferredRoles,
      preferredRoleFamilies:
        preferredRoleFamilies.length > 0 || preferredRoles.length === 0
          ? preferredRoleFamilies
          : jobNormalizationService.getRoleFamiliesForRoles(preferredRoles),
      skills: capStrings(input.skills),
      preferredLocations: capStrings(input.preferredLocations),
      remotePreferences: enumValues(
        input.remotePreferences,
        ['remote', 'hybrid', 'onsite', 'unknown'],
        'remote preference',
      ),
      employmentTypes: enumValues(
        input.employmentTypes,
        ['internship', 'full_time', 'part_time', 'contract', 'unknown'],
        'employment type',
      ),
      seniority,
    };
  }

  serializeProfile(user = {}) {
    const profile = user.profile || {};
    return {
      preferredRoles: profile.preferredRoles || [],
      preferredRoleFamilies: profile.preferredRoleFamilies || [],
      skills: profile.skills || [],
      preferredLocations: profile.preferredLocations || [],
      remotePreferences: profile.remotePreferences || [],
      employmentTypes: profile.employmentTypes || [],
      seniority: profile.seniority || 'unknown',
      resumeText: profile.resumeText || profile.extractedTextPreview || '',
      inferredRoles: profile.inferredRoles || [],
      sections: profile.sections || {},
      extractedTextPreview: profile.extractedTextPreview || '',
      resumeFilename: profile.resumeFilename || null,
      resumeOriginalName: profile.resumeOriginalName || null,
      resumeUploadedAt: profile.resumeUploadedAt || null,
      profileCompletion: this.calculateProfileCompletion(profile),
    };
  }

  calculateProfileCompletion(profile = {}) {
    const checks = [
      (profile.skills || []).length > 0,
      (profile.preferredRoles || []).length > 0 ||
        (profile.preferredRoleFamilies || []).length > 0,
      profile.seniority && profile.seniority !== 'unknown',
      Boolean(profile.resumeText || profile.extractedTextPreview),
      (profile.preferredLocations || []).length > 0 ||
        (profile.remotePreferences || []).length > 0,
    ];

    return Math.round(
      (checks.filter(Boolean).length / checks.length) * 100,
    );
  }

  async updateResumeProfile(analysis, file) {
    const profile = this.buildProfilePayload({
      parsedResume: analysis.parsed_resume,
      userProfile: analysis.user_profile,
      file,
    });

    await LocalProfile.findOneAndUpdate(
      { key: LOCAL_PROFILE_KEY },
      {
        $set: {
          key: LOCAL_PROFILE_KEY,
          profile,
          'activity.lastActiveAt': new Date(),
        },
      },
      { upsert: true, new: true, runValidators: true },
    );

    return profile;
  }

  async updatePreferences(input) {
    const updates = this.sanitizePreferenceInput(input);

    const localProfile = await LocalProfile.findOneAndUpdate(
      { key: LOCAL_PROFILE_KEY },
      {
        $set: {
          key: LOCAL_PROFILE_KEY,
          ...Object.fromEntries(
            Object.entries(updates).map(([key, value]) => [`profile.${key}`, value]),
          ),
        },
      },
      { upsert: true, new: true, runValidators: true },
    ).lean();

    return this.serializeProfile(localProfile);
  }

  async recordInteraction({ jobId, type, active = true } = {}) {
    if (!jobId || typeof jobId !== 'string') {
      throw new AppError('Job ID is required', 400);
    }

    if (typeof type !== 'string' || !Object.hasOwn(interactionFieldMap, type)) {
      throw new AppError('Unsupported interaction type', 400);
    }

    const job = await Job.findById(jobId).lean();
    if (!job) {
      throw new AppError('Job not found', 404);
    }

    const isActive = active !== false && active !== 'false';
    const field = interactionFieldMap[type];
    const update = !isActive
      ? {
          $pull: { [field]: jobId, 'activity.entries': { jobId, type } },
          $set: { 'activity.lastActiveAt': new Date() },
        }
      : {
          $addToSet: { [field]: jobId },
          $push: {
            'activity.entries': { jobId, type, at: new Date() },
          },
          $set: { 'activity.lastActiveAt': new Date() },
        };

    const localProfile = await LocalProfile.findOneAndUpdate(
      { key: LOCAL_PROFILE_KEY },
      update,
      { upsert: true, new: true },
    ).lean();

    return {
      jobId,
      type,
      active: isActive,
      counts: {
        saved: localProfile?.activity?.savedJobIds?.length || 0,
        viewed: localProfile?.activity?.viewedJobIds?.length || 0,
        applied: localProfile?.activity?.appliedJobIds?.length || 0,
      },
    };
  }

  async buildBehaviorWeights(user) {
    const activity = user.activity || {};
    const weightedIds = new Map();

    for (const [type, weight] of Object.entries(interactionWeights)) {
      const ids = activity[`${type}JobIds`] || [];
      for (const id of ids) {
        const key = String(id);
        weightedIds.set(key, Math.max(weightedIds.get(key) || 0, weight));
      }
    }

    if (!weightedIds.size) {
      return {
        role_family_weights: {},
        skill_weights: {},
      };
    }

    const jobs = await Job.find({ _id: { $in: [...weightedIds.keys()] } }).lean();
    const roleScores = {};
    const skillScores = {};

    for (const job of jobs) {
      const weight = weightedIds.get(String(job._id)) || 0;
      if (job.roleFamily) {
        roleScores[job.roleFamily] = (roleScores[job.roleFamily] || 0) + weight;
      }

      for (const skill of job.skills || []) {
        skillScores[skill] = (skillScores[skill] || 0) + weight;
      }
    }

    const normalize = scores => {
      const max = Math.max(...Object.values(scores), 0);
      if (!max) return {};

      return Object.fromEntries(
        Object.entries(scores).map(([key, value]) => [
          key,
          Number((value / max).toFixed(3)),
        ]),
      );
    };

    return {
      role_family_weights: normalize(roleScores),
      skill_weights: normalize(skillScores),
    };
  }

  async buildRecommendationProfile(localProfile) {
    const profile = localProfile.profile || {};
    const behaviorWeights = await this.buildBehaviorWeights(localProfile);

    const preferredRoles = profile.preferredRoles || [];
    const preferredRoleFamilies =
      profile.preferredRoleFamilies?.length > 0
        ? profile.preferredRoleFamilies
        : preferredRoles.length > 0
          ? jobNormalizationService.getRoleFamiliesForRoles(preferredRoles)
          : topKeys(behaviorWeights.role_family_weights, 3);

    const skills =
      profile.skills?.length > 0
        ? profile.skills
        : topKeys(behaviorWeights.skill_weights, 10);

    return {
      user_id: String(localProfile._id || 'local'),
      preferred_roles: preferredRoles,
      preferred_role_families: preferredRoleFamilies,
      skills,
      preferred_locations: profile.preferredLocations || [],
      remote_preferences: profile.remotePreferences || [],
      employment_types: profile.employmentTypes || [],
      seniority: profile.seniority || 'unknown',
      resume_text: profile.resumeText || profile.extractedTextPreview || '',
      behavior_weights: behaviorWeights,
    };
  }

  hasRecommendationProfile(profile) {
    return Boolean(
      (profile.preferred_roles || []).length ||
        (profile.preferred_role_families || []).length ||
        (profile.skills || []).length ||
        (profile.preferred_locations || []).length ||
        Object.keys(profile.behavior_weights?.role_family_weights || {}).length ||
        Object.keys(profile.behavior_weights?.skill_weights || {}).length,
    );
  }

  async recommendForUserDocument(
    localProfile,
    { limit = 20, candidateLimit = 500, recommendationProfile } = {},
  ) {
    const profile =
      recommendationProfile ||
      (await this.buildRecommendationProfile(localProfile));
    if (!this.hasRecommendationProfile(profile)) {
      return [];
    }

    const jobs = await Job.find({ isActive: true })
      .sort({ postedAt: -1, scrapedAt: -1 })
      .limit(candidateLimit)
      .lean();

    if (!jobs.length) {
      return [];
    }

    // The Rust engine accepts camelCase Mongo documents directly and
    // converts them to the snake_case wire shape internally.
    const response = await intelligenceService.recommend({
      userProfile: profile,
      jobs,
      topK: limit,
    });

    const jobsById = new Map(jobs.map(job => [String(job._id), job]));
    const savedJobIds = new Set(
      (localProfile.activity?.savedJobIds || []).map(value => String(value)),
    );
    const viewedJobIds = new Set(
      (localProfile.activity?.viewedJobIds || []).map(value => String(value)),
    );
    const appliedJobIds = new Set(
      (localProfile.activity?.appliedJobIds || []).map(value => String(value)),
    );

    return (response.recommendations || [])
      .map(item => {
        const job = jobsById.get(String(item.job?.job_id));
        if (!job) return null;

        return {
          score: item.score,
          reasons: item.explanation?.reasons || [],
          features: item.features || {},
          job: {
            ...job,
            isSaved: savedJobIds.has(String(job._id)),
            isViewed: viewedJobIds.has(String(job._id)),
            isApplied: appliedJobIds.has(String(job._id)),
          },
        };
      })
      .filter(Boolean);
  }

  async getRecommendations(options = {}) {
    const localProfile = await this.getLocalProfile();
    return this.recommendForUserDocument(localProfile, options);
  }

  async getDashboard() {
    const localProfile = await this.getLocalProfile();
    const recommendationProfile =
      await this.buildRecommendationProfile(localProfile);
    const recommendations = await this.recommendForUserDocument(localProfile, {
      limit: 8,
      candidateLimit: 500,
      recommendationProfile,
    });

    const totalActiveJobs = await Job.countDocuments({ isActive: true });
    const activeSources = await Job.distinct('source', { isActive: true });

    return {
      hasProfile: this.hasRecommendationProfile(recommendationProfile),
      profile: this.serializeProfile(localProfile),
      metrics: {
        jobsFound: totalActiveJobs,
        saved: localProfile.activity?.savedJobIds?.length || 0,
        viewed: localProfile.activity?.viewedJobIds?.length || 0,
        applied: localProfile.activity?.appliedJobIds?.length || 0,
        sources: activeSources.length,
      },
      recommendations,
      savedJobIds: (localProfile.activity?.savedJobIds || []).map(value => String(value)),
      viewedJobIds: (localProfile.activity?.viewedJobIds || []).map(value => String(value)),
      appliedJobIds: (localProfile.activity?.appliedJobIds || []).map(value => String(value)),
    };
  }

  async getSavedLibrary() {
    const localProfile = await this.getLocalProfile();
    const activity = localProfile.activity || {};

    // Latest timestamp per (job, type); ids without entries (created
    // before entry tracking) still surface with a null timestamp.
    const latestByKey = new Map();
    for (const entry of activity.entries || []) {
      const key = `${String(entry.jobId)}:${entry.type}`;
      const at = entry.at ? new Date(entry.at).getTime() : 0;
      if (!latestByKey.has(key) || at > latestByKey.get(key).at) {
        latestByKey.set(key, { jobId: String(entry.jobId), type: entry.type, at: at || null });
      }
    }

    const collect = (type, ids) => {
      const byJob = new Map();
      for (const id of ids || []) {
        const jobId = String(id);
        byJob.set(jobId, latestByKey.get(`${jobId}:${type}`)?.at ?? null);
      }
      return [...byJob.entries()].map(([jobId, at]) => ({ jobId, at }));
    };

    const savedRefs = collect('saved', activity.savedJobIds);
    const appliedRefs = collect('applied', activity.appliedJobIds);
    const viewedRefs = collect('viewed', activity.viewedJobIds);

    const allIds = [
      ...new Set([...savedRefs, ...appliedRefs, ...viewedRefs].map(ref => ref.jobId)),
    ];
    const jobs = allIds.length
      ? await Job.find({ _id: { $in: allIds } }).lean()
      : [];
    const jobsById = new Map(jobs.map(job => [String(job._id), job]));

    const withJobs = refs =>
      refs
        .filter(ref => jobsById.has(ref.jobId))
        .sort((a, b) => (b.at || 0) - (a.at || 0))
        .map(ref => ({
          job: jobsById.get(ref.jobId),
          at: ref.at ? new Date(ref.at).toISOString() : null,
        }));

    return {
      saved: withJobs(savedRefs),
      applied: withJobs(appliedRefs),
      viewed: withJobs(viewedRefs),
    };
  }
}

export default new ProfileService();
