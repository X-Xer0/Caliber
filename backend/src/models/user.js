import { Schema, model } from 'mongoose';
import bcrypt from 'bcryptjs';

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

const activitySchema = new Schema(
    {
        viewedJobIds: [{ type: Schema.Types.ObjectId, ref: 'Job' }],
        savedJobIds: [{ type: Schema.Types.ObjectId, ref: 'Job' }],
        appliedJobIds: [{ type: Schema.Types.ObjectId, ref: 'Job' }],
        lastActiveAt: {
            type: Date,
        },
    },
    { _id: false },
);

const userSchema = new Schema(
    {
        fullName: {
            type: String,
            required: true,
            trim: true,
            minlength: 2,
            maxlength: 120,
        },
        email: {
            type: String,
            required: true,
            unique: true,
            lowercase: true,
            trim: true,
            index: true,
        },
        passwordHash: {
            type: String,
            required: true,
            select: false,
        },
        refreshTokenHash: {
            type: String,
            select: false,
        },
        refreshTokenExpiresAt: {
            type: Date,
        },
        passwordResetTokenHash: {
            type: String,
            select: false,
        },
        passwordResetExpiresAt: {
            type: Date,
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

userSchema.methods.comparePassword = async function (password) {
    return bcrypt.compare(password, this.passwordHash);
};

export default model('User', userSchema);
