import Job from '../models/jobs.js';
import User from '../models/user.js';
import AppError from '../utils/appError.js';
import intelligenceService from './intelligenceService.js';
import jobNormalizationService from './jobNormalizationService.js';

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
  async getUser(userId) {
    const user = await User.findById(userId).lean();
    if (!user) {
      throw new AppError('User not found', 404);
    }
    return user;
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
    const preferredRoles = uniqueStrings(input.preferredRoles);
    const preferredRoleFamilies = uniqueStrings(input.preferredRoleFamilies);

    return {
      preferredRoles,
      preferredRoleFamilies:
        preferredRoleFamilies.length > 0 || preferredRoles.length === 0
          ? preferredRoleFamilies
          : jobNormalizationService.getRoleFamiliesForRoles(preferredRoles),
      skills: uniqueStrings(input.skills),
      preferredLocations: uniqueStrings(input.preferredLocations),
      remotePreferences: uniqueStrings(input.remotePreferences),
      employmentTypes: uniqueStrings(input.employmentTypes),
      seniority: input.seniority || 'unknown',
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

  async updateResumeProfile(userId, analysis, file) {
    const profile = this.buildProfilePayload({
      parsedResume: analysis.parsed_resume,
      userProfile: analysis.user_profile,
      file,
    });

    await User.findByIdAndUpdate(
      userId,
      {
        $set: {
          profile,
          'activity.lastActiveAt': new Date(),
        },
      },
      { new: true },
    );

    return profile;
  }

  async updatePreferences(userId, input) {
    const updates = this.sanitizePreferenceInput(input);

    const user = await User.findByIdAndUpdate(
      userId,
      {
        $set: Object.fromEntries(
          Object.entries(updates).map(([key, value]) => [`profile.${key}`, value]),
        ),
      },
      { new: true },
    ).lean();

    if (!user) {
      throw new AppError('User not found', 404);
    }

    return this.serializeProfile(user);
  }

  async recordInteraction(userId, { jobId, type, active = true }) {
    if (!jobId) {
      throw new AppError('Job ID is required', 400);
    }

    if (!interactionFieldMap[type]) {
      throw new AppError('Unsupported interaction type', 400);
    }

    const job = await Job.findById(jobId).lean();
    if (!job) {
      throw new AppError('Job not found', 404);
    }

    const isActive = active !== false && active !== 'false';
    const field = interactionFieldMap[type];
    const update =
      !isActive
        ? {
            $pull: { [field]: jobId },
            $set: { 'activity.lastActiveAt': new Date() },
          }
        : {
            $addToSet: { [field]: jobId },
            $set: { 'activity.lastActiveAt': new Date() },
          };

    const user = await User.findByIdAndUpdate(userId, update, {
      new: true,
    }).lean();

    return {
      jobId,
      type,
      active: isActive,
      counts: {
        saved: user?.activity?.savedJobIds?.length || 0,
        viewed: user?.activity?.viewedJobIds?.length || 0,
        applied: user?.activity?.appliedJobIds?.length || 0,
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

  async buildRecommendationProfile(user) {
    const profile = user.profile || {};
    const behaviorWeights = await this.buildBehaviorWeights(user);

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
      user_id: String(user._id),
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

  async recommendForUserDocument(user, { limit = 20, candidateLimit = 500 } = {}) {
    const profile = await this.buildRecommendationProfile(user);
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

    const recommendationJobs = jobs.map(job =>
      jobNormalizationService.toRecommendationJob(job),
    );

    const response = await intelligenceService.recommend({
      userProfile: profile,
      jobs: recommendationJobs,
      topK: limit,
    });

    const jobsById = new Map(jobs.map(job => [String(job._id), job]));
    const savedJobIds = new Set(
      (user.activity?.savedJobIds || []).map(value => String(value)),
    );
    const viewedJobIds = new Set(
      (user.activity?.viewedJobIds || []).map(value => String(value)),
    );
    const appliedJobIds = new Set(
      (user.activity?.appliedJobIds || []).map(value => String(value)),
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

  async getRecommendations(userId, options = {}) {
    const user = await this.getUser(userId);
    return this.recommendForUserDocument(user, options);
  }

  async getDashboard(userId) {
    const user = await this.getUser(userId);
    const recommendationProfile = await this.buildRecommendationProfile(user);
    const recommendations = await this.recommendForUserDocument(user, {
      limit: 8,
      candidateLimit: 500,
    });

    const totalActiveJobs = await Job.countDocuments({ isActive: true });
    const activeSources = await Job.distinct('source', { isActive: true });

    return {
      hasProfile: this.hasRecommendationProfile(recommendationProfile),
      profile: this.serializeProfile(user),
      metrics: {
        jobsFound: totalActiveJobs,
        saved: user.activity?.savedJobIds?.length || 0,
        viewed: user.activity?.viewedJobIds?.length || 0,
        applied: user.activity?.appliedJobIds?.length || 0,
        sources: activeSources.length,
      },
      recommendations,
      savedJobIds: (user.activity?.savedJobIds || []).map(value => String(value)),
      viewedJobIds: (user.activity?.viewedJobIds || []).map(value => String(value)),
      appliedJobIds: (user.activity?.appliedJobIds || []).map(value => String(value)),
    };
  }
}

export default new ProfileService();
