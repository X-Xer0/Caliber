import { Schema, model } from 'mongoose';

// Single-user localhost profile. One singleton document (key: 'local')
// replaces the former per-account User profile/activity embeds. MongoDB
// holds jobs plus this settings document only; there is no sign-in data.

const seniorityValues = [
  'internship',
  'entry',
  'junior',
  'mid',
  'senior',
  'unknown',
];

const remoteTypes = ['remote', 'hybrid', 'onsite', 'unknown'];
const employmentTypes = [
  'internship',
  'full_time',
  'part_time',
  'contract',
  'unknown',
];

const inferredRoleSchema = new Schema(
  {
    role: {
      type: String,
      trim: true,
    },
    confidence: {
      type: Number,
      min: 0,
      max: 1,
    },
  },
  { _id: false },
);

const profileSchema = new Schema(
  {
    preferredRoles: [{ type: String, trim: true }],
    preferredRoleFamilies: [{ type: String, trim: true }],
    skills: [{ type: String, trim: true }],
    preferredLocations: [{ type: String, trim: true }],
    remotePreferences: [{ type: String, enum: remoteTypes }],
    employmentTypes: [{ type: String, enum: employmentTypes }],
    seniority: {
      type: String,
      enum: seniorityValues,
      default: 'unknown',
    },
    resumeText: {
      type: String,
      default: '',
    },
    inferredRoles: {
      type: [inferredRoleSchema],
      default: [],
    },
    sections: {
      type: Map,
      of: String,
      default: () => ({}),
    },
    extractedTextPreview: {
      type: String,
      default: '',
    },
    resumeFilename: {
      type: String,
    },
    resumeOriginalName: {
      type: String,
    },
    resumeUploadedAt: {
      type: Date,
    },
  },
  { _id: false },
);

const activityEntrySchema = new Schema(
  {
    jobId: { type: Schema.Types.ObjectId, ref: 'Job', required: true },
    type: { type: String, enum: ['saved', 'viewed', 'applied'], required: true },
    at: { type: Date, default: Date.now },
  },
  { _id: false },
);

const activitySchema = new Schema(
  {
    viewedJobIds: [{ type: Schema.Types.ObjectId, ref: 'Job' }],
    savedJobIds: [{ type: Schema.Types.ObjectId, ref: 'Job' }],
    appliedJobIds: [{ type: Schema.Types.ObjectId, ref: 'Job' }],
    // Timestamped history behind the saved/applied library. The id
    // arrays above stay authoritative for counts and membership.
    entries: { type: [activityEntrySchema], default: [] },
    lastActiveAt: {
      type: Date,
    },
  },
  { _id: false },
);

const localProfileSchema = new Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      default: 'local',
    },
    profile: {
      type: profileSchema,
      default: () => ({}),
    },
    activity: {
      type: activitySchema,
      default: () => ({}),
    },
  },
  {
    timestamps: true,
  },
);

const LocalProfile = model('LocalProfile', localProfileSchema);

export const LOCAL_PROFILE_KEY = 'local';

export async function getLocalProfileDocument() {
  return LocalProfile.findOneAndUpdate(
    { key: LOCAL_PROFILE_KEY },
    { $setOnInsert: { key: LOCAL_PROFILE_KEY } },
    { upsert: true, new: true },
  ).lean();
}

export default LocalProfile;
