import crypto from 'crypto';
import fs from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { isSafeJobUrl } from '../utils/validation.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const taxonomyDir = join(
  __dirname,
  '../../../caliber_intelligence/recommendation_engine/taxonomy',
);

const loadJson = filename =>
  JSON.parse(fs.readFileSync(join(taxonomyDir, filename), 'utf-8'));

const skillsTaxonomy = loadJson('skills.json');
const rolesTaxonomy = loadJson('roles.json');
const roleFamilies = loadJson('role_families.json');
const seniorityTaxonomy = loadJson('seniority.json');

const indianCities = new Set(
  [
    'bengaluru',
    'bangalore',
    'mumbai',
    'pune',
    'hyderabad',
    'delhi',
    'new delhi',
    'gurgaon',
    'gurugram',
    'noida',
    'chennai',
    'kolkata',
    'ahmedabad',
    'remote',
  ].map(value => value.toLowerCase()),
);

const employmentKeywords = {
  internship: ['intern', 'internship', 'trainee'],
  full_time: ['full time', 'full-time', 'permanent'],
  part_time: ['part time', 'part-time'],
  contract: ['contract', 'contractor', 'freelance'],
};

const normalizeText = value =>
  String(value || '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

const escapeRegExp = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const buildAliasEntries = taxonomy =>
  Object.entries(taxonomy).flatMap(([canonical, aliases]) => [
    [canonical.toLowerCase(), canonical],
    ...aliases.map(alias => [alias.toLowerCase(), canonical]),
  ]);

const skillAliases = buildAliasEntries(skillsTaxonomy);
const roleEntries = Object.entries(rolesTaxonomy).map(([canonical, aliases]) => ({
  role: canonical,
  candidates: [canonical, ...aliases].map(value => value.toLowerCase()),
}));

const canonicalizeArray = values =>
  [...new Set((values || []).map(value => String(value || '').trim()).filter(Boolean))];

const scoreEntries = scoreMap =>
  [...scoreMap.entries()].sort((left, right) => right[1] - left[1]);

const titleCase = value =>
  value
    .split(/\s+/)
    .filter(Boolean)
    .map(part => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(' ');

const subtractTime = (date, amount, unit) => {
  const next = new Date(date);

  switch (unit) {
    case 'minute':
      next.setMinutes(next.getMinutes() - amount);
      break;
    case 'hour':
      next.setHours(next.getHours() - amount);
      break;
    case 'day':
      next.setDate(next.getDate() - amount);
      break;
    case 'week':
      next.setDate(next.getDate() - amount * 7);
      break;
    case 'month':
      next.setMonth(next.getMonth() - amount);
      break;
    case 'year':
      next.setFullYear(next.getFullYear() - amount);
      break;
    default:
      break;
  }

  return next;
};

class JobNormalizationService {
  extractSkills(text) {
    const normalized = normalizeText(text);
    const found = new Set();

    for (const [alias, canonical] of skillAliases) {
      const pattern = new RegExp(`(?<!\\w)${escapeRegExp(alias)}(?!\\w)`, 'i');
      if (pattern.test(normalized)) {
        found.add(canonical);
      }
    }

    return [...found].sort();
  }

  inferRoles(text, skills = []) {
    const normalized = normalizeText(text);
    const score = new Map();

    for (const entry of roleEntries) {
      if (
        entry.candidates.some(candidate =>
          new RegExp(`(?<!\\w)${escapeRegExp(candidate)}(?!\\w)`, 'i').test(
            normalized,
          ),
        )
      ) {
        score.set(entry.role, (score.get(entry.role) || 0) + 3);
      }
    }

    const skillSet = new Set(skills.map(skill => skill.toLowerCase()));
    if (
      ['react', 'javascript', 'typescript'].some(skill => skillSet.has(skill))
    ) {
      score.set(
        'Frontend Developer',
        (score.get('Frontend Developer') || 0) + 2,
      );
    }
    if (
      ['django', 'fastapi', 'flask', 'postgresql', 'sql'].some(skill =>
        skillSet.has(skill),
      )
    ) {
      score.set(
        'Backend Developer',
        (score.get('Backend Developer') || 0) + 2,
      );
    }
    if (
      [
        'pytorch',
        'tensorflow',
        'scikit-learn',
        'nlp',
        'computer vision',
        'llm',
      ].some(skill => skillSet.has(skill))
    ) {
      score.set(
        'Machine Learning Engineer',
        (score.get('Machine Learning Engineer') || 0) + 3,
      );
    }
    if (['pandas', 'sql', 'numpy'].some(skill => skillSet.has(skill))) {
      score.set('Data Analyst', (score.get('Data Analyst') || 0) + 1);
      score.set('Data Scientist', (score.get('Data Scientist') || 0) + 1);
    }
    if (['docker', 'kubernetes', 'aws'].some(skill => skillSet.has(skill))) {
      score.set('DevOps Engineer', (score.get('DevOps Engineer') || 0) + 2);
    }

    if (!score.size) {
      score.set('Software Engineer', 1);
    }

    return scoreEntries(score).map(([role]) => role).slice(0, 4);
  }

  inferEmploymentType({ title, description }) {
    const text = normalizeText(`${title} ${description}`);

    for (const [employmentType, keywords] of Object.entries(employmentKeywords)) {
      if (keywords.some(keyword => text.includes(keyword))) {
        return employmentType;
      }
    }

    return 'unknown';
  }

  inferSeniority({ title, experienceRequired, description }) {
    const text = normalizeText(`${title} ${experienceRequired} ${description}`);

    // Word boundaries keep "international" from reading as an internship.
    // Priority order lets a senior title win over a years keyword that
    // also appears in the mid-level list. Mirrors SeniorityInference (Py).
    if (/\bintern(?:ship)?s?\b/.test(text) || /\btraininee?s?\b/.test(text)) {
      return 'internship';
    }

    for (const seniority of ['senior', 'mid', 'junior', 'entry']) {
      const keywords = seniorityTaxonomy[seniority] || [];
      if (
        keywords.some(keyword =>
          new RegExp(`\\b${escapeRegExp(keyword.toLowerCase())}\\b`).test(text),
        )
      ) {
        return seniority;
      }
    }

    const yearsMatch = text.match(/(\d+)\+?\s*(?:years?|yrs?)/i);
    if (yearsMatch) {
      const years = Number.parseInt(yearsMatch[1], 10);
      if (years <= 1) return 'entry';
      if (years <= 2) return 'junior';
      if (years <= 5) return 'mid';
      return 'senior';
    }

    return 'unknown';
  }

  inferRemoteType({ location, title, description }) {
    const text = normalizeText(`${location} ${title} ${description}`);

    if (text.includes('hybrid')) return 'hybrid';
    if (text.includes('remote') || text.includes('work from home')) {
      return 'remote';
    }
    if (normalizeText(location)) return 'onsite';
    return 'unknown';
  }

  parsePostedAt(timePosted, fallbackDate = new Date()) {
    if (!timePosted) return fallbackDate;

    const direct = new Date(timePosted);
    if (!Number.isNaN(direct.getTime())) {
      return direct;
    }

    const normalized = normalizeText(timePosted);
    if (!normalized || normalized === 'recently') {
      return fallbackDate;
    }

    if (normalized.includes('just now') || normalized.includes('today')) {
      return fallbackDate;
    }

    if (normalized.includes('yesterday')) {
      return subtractTime(fallbackDate, 1, 'day');
    }

    const match = normalized.match(
      /(\d+)\s*(minute|hour|day|week|month|year)s?\s*ago/,
    );

    if (!match) return fallbackDate;

    return subtractTime(
      fallbackDate,
      Number.parseInt(match[1], 10),
      match[2],
    );
  }

  parseSalary(salaryText) {
    const normalized = normalizeText(salaryText);
    if (!normalized || normalized.includes('not disclosed')) {
      return { salaryMin: null, salaryMax: null };
    }

    // Strip Indian-style grouping first so "6,00,000" reads as 600000.
    const compact = normalized.replace(/,/g, '');
    const matches = [...compact.matchAll(/(\d+(?:\.\d+)?)\s*(k\b)?/g)];
    if (!matches.length) {
      return { salaryMin: null, salaryMax: null };
    }

    const usesLakhs =
      normalized.includes('lpa') ||
      normalized.includes('lac') ||
      normalized.includes('lakh');

    const values = matches.map(match => {
      const parsed = Number.parseFloat(match[1]);
      if (usesLakhs) return Math.round(parsed * 100000);
      return Math.round(match[2] ? parsed * 1000 : parsed);
    });

    if (values.length === 1) {
      return { salaryMin: values[0], salaryMax: values[0] };
    }

    return {
      salaryMin: Math.min(...values),
      salaryMax: Math.max(...values),
    };
  }

  extractLocation(location) {
    const normalized = normalizeText(location);
    if (!normalized) {
      return { locationCity: null, locationCountry: null };
    }

    const parts = location
      .split(/[,/|]/)
      .map(value => value.trim())
      .filter(Boolean);

    const locationCity = parts.find(
      part => !/(remote|hybrid|onsite|work from home)/i.test(part),
    );

    if (!locationCity) {
      return {
        locationCity: null,
        locationCountry: normalized.includes('india') ? 'India' : null,
      };
    }

    const city = titleCase(locationCity);
    const country =
      normalized.includes('india') || indianCities.has(locationCity.toLowerCase())
        ? 'India'
        : null;

    return { locationCity: city, locationCountry: country };
  }

  getRoleFamiliesForRoles(roles = []) {
    return canonicalizeArray(
      roles.map(role => roleFamilies[role]).filter(Boolean),
    ).sort();
  }

  createCanonicalJobId({ title, company, locationCity }) {
    return crypto
      .createHash('sha1')
      .update(
        [
          normalizeText(title),
          normalizeText(company),
          normalizeText(locationCity),
        ].join('|'),
      )
      .digest('hex');
  }

  normalizeScrapedJob(jobData, source) {
    const title = String(jobData.job_title || jobData.title || 'No Title').trim();
    const company = String(
      jobData.company_name || jobData.company || 'No Company',
    ).trim();
    const description = String(jobData.description || '').trim();
    const location = String(
      jobData.job_location || jobData.location || 'Remote/Not Specified',
    ).trim();
    const salary = String(jobData.salary || 'Not Disclosed').trim();
    const experienceRequired = String(
      jobData.experience_required || jobData.experience || '',
    ).trim();
    const timePosted = String(jobData.time_posted || 'Recently').trim();
    const scrapedAt = new Date();

    const skills = this.extractSkills(`${title}\n${description}`);
    const inferredRoles = this.inferRoles(`${title}\n${description}`, skills);
    const roleFamily = this.getRoleFamiliesForRoles(inferredRoles)[0] || 'Unknown';
    const { locationCity, locationCountry } = this.extractLocation(location);
    const remoteType = this.inferRemoteType({ location, title, description });
    const employmentType = this.inferEmploymentType({ title, description });
    const seniority = this.inferSeniority({
      title,
      experienceRequired,
      description,
    });
    const postedAt = this.parsePostedAt(timePosted, scrapedAt);
    const { salaryMin, salaryMax } = this.parseSalary(salary);
    const canonicalJobId = this.createCanonicalJobId({
      title,
      company,
      locationCity,
    });

    return {
      jobId: String(
        jobData.job_id || jobData.jobId || canonicalJobId.slice(0, 16),
      ),
      title,
      normalizedTitle: normalizeText(title),
      company,
      timePosted,
      numApplicants: Number.parseInt(jobData.num_applicants, 10) || 0,
      jobUrl: (() => {
        const rawUrl = String(jobData.job_link || jobData.jobUrl || '').trim();
        return isSafeJobUrl(rawUrl) ? rawUrl : '';
      })(),
      location,
      locationCity,
      locationCountry,
      salary,
      salaryMin,
      salaryMax,
      source,
      remoteType,
      employmentType,
      seniority,
      roleFamily,
      skills,
      experienceRequired,
      description,
      postedAt,
      canonicalJobId,
      scrapedAt,
      isActive: true,
    };
  }

  toRecommendationJob(job) {
    return {
      job_id: String(job._id),
      title: job.title,
      role_family: job.roleFamily || 'Unknown',
      company: job.company,
      location_city: job.locationCity || null,
      location_country: job.locationCountry || null,
      remote_type: job.remoteType || 'unknown',
      employment_type: job.employmentType || 'unknown',
      seniority: job.seniority || 'unknown',
      skills: job.skills || [],
      description: job.description || '',
      posted_at: job.postedAt || job.scrapedAt || null,
      source: job.source || 'unknown',
      salary_min: job.salaryMin ?? null,
      salary_max: job.salaryMax ?? null,
      is_active: job.isActive !== false,
      canonical_job_id: job.canonicalJobId || null,
    };
  }
}

export default new JobNormalizationService();
