import { Schema, model } from 'mongoose';

const sourceValues = [
  'linkedin',
  'naukri',
  'indeed',
  'internshala',
  'company_portal',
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
const seniorityValues = [
  'internship',
  'entry',
  'junior',
  'mid',
  'senior',
  'unknown',
];

const jobSchema = new Schema(
  {
    // Common fields
    jobId: {
      type: String,
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    company: {
      type: String,
      required: true,
      trim: true,
    },
    source: {
      type: String,
      required: true,
      enum: sourceValues,
      index: true,
    },
    normalizedTitle: {
      type: String,
      trim: true,
    },
    roleFamily: {
      type: String,
      default: 'Unknown',
      index: true,
    },
    skills: [
      {
        type: String,
        trim: true,
      },
    ],

    // LinkedIn specific
    timePosted: {
      type: String,
    },
    numApplicants: {
      type: Number,
    },

    // Naukri specific
    location: {
      type: String,
      trim: true,
    },
    locationCity: {
      type: String,
      trim: true,
    },
    locationCountry: {
      type: String,
      trim: true,
    },
    remoteType: {
      type: String,
      enum: remoteTypes,
      default: 'unknown',
      index: true,
    },
    employmentType: {
      type: String,
      enum: employmentTypes,
      default: 'unknown',
      index: true,
    },
    seniority: {
      type: String,
      enum: seniorityValues,
      default: 'unknown',
      index: true,
    },
    experienceRequired: {
      type: String,
    },
    description: {
      type: String,
    },
    jobUrl: {
      type: String,
      trim: true,
    },
    postedAt: {
      type: Date,
      index: true,
    },
    salary: {
      type: String,
      trim: true,
    },
    salaryMin: {
      type: Number,
    },
    salaryMax: {
      type: Number,
    },
    canonicalJobId: {
      type: String,
      index: true,
    },

    // Metadata
    scrapedAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  },
);

// Compound index for uniqueness across source
jobSchema.index({ jobId: 1, source: 1 }, { unique: true });

// Text index for search
jobSchema.index({
  title: 'text',
  company: 'text',
  description: 'text',
  location: 'text',
});

// Static method to upsert job
jobSchema.statics.upsertJob = async function (jobData) {
  const filter = { jobId: jobData.jobId, source: jobData.source };
  const update = { ...jobData, scrapedAt: new Date() };
  const options = { upsert: true, new: true, setDefaultsOnInsert: true };

  return this.findOneAndUpdate(filter, update, options);
};

export default model('Job', jobSchema);
