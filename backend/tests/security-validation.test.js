import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  isSafeJobUrl,
  parseDaysOld,
  parseLimit,
  parseMaxPages,
  parsePage,
  requireKeyword,
  stringQuery,
} from '../src/utils/validation.js';
import jobNormalizationService from '../src/services/jobNormalizationService.js';
import profileService from '../src/services/profileService.js';

describe('parseDaysOld (DELETE /api/jobs/old gate)', () => {
  it('defaults to 30 only when absent', () => {
    assert.equal(parseDaysOld(undefined), 30);
    assert.equal(parseDaysOld(''), 30);
  });

  it('accepts the 1..365 range', () => {
    assert.equal(parseDaysOld('1'), 1);
    assert.equal(parseDaysOld('365'), 365);
    assert.equal(parseDaysOld(7), 7);
  });

  it('rejects the wipe forms and out-of-range values', () => {
    for (const bad of ['0', '-99999', '-1', '366', 'abc', '1.5']) {
      assert.throws(() => parseDaysOld(bad), /daysOld/, `value ${bad}`);
    }
  });
});

describe('parseMaxPages (scrape cap)', () => {
  it('defaults to 1 and accepts 1..3', () => {
    assert.equal(parseMaxPages(undefined), 1);
    assert.equal(parseMaxPages(1), 1);
    assert.equal(parseMaxPages('3'), 3);
  });

  it('rejects 0, negatives, and values above the cap', () => {
    for (const bad of [0, -1, 4, 99, 'abc']) {
      assert.throws(() => parseMaxPages(bad), /maxPages/, `value ${bad}`);
    }
  });
});

describe('parsePage and parseLimit', () => {
  it('rejects non-positive pages instead of producing a negative skip', () => {
    assert.equal(parsePage(undefined), 1);
    assert.equal(parsePage('2'), 2);
    for (const bad of ['0', '-3', 'abc']) {
      assert.throws(() => parsePage(bad), /page/, `value ${bad}`);
    }
  });

  it('clamps limits into 1..200', () => {
    assert.equal(parseLimit(undefined, 60), 60);
    assert.equal(parseLimit('1000', 60), 200);
    assert.equal(parseLimit('0', 60), 1);
    assert.throws(() => parseLimit('abc', 60), /limit/);
  });
});

describe('requireKeyword and stringQuery', () => {
  it('requires a non-empty keyword string', () => {
    assert.equal(requireKeyword('  react '), 'react');
    for (const bad of ['', '   ', undefined, 42, {}]) {
      assert.throws(() => requireKeyword(bad), /Keyword/, `value ${String(bad)}`);
    }
  });

  it('rejects operator objects in query values', () => {
    assert.equal(stringQuery('linkedin', 'source'), 'linkedin');
    assert.equal(stringQuery(undefined, 'source'), undefined);
    assert.throws(() => stringQuery({ $ne: 'x' }, 'source'), /source must be text/);
    assert.throws(() => stringQuery(['a'], 'source'), /source must be text/);
  });
});

describe('isSafeJobUrl', () => {
  it('allows https LinkedIn and Naukri links', () => {
    assert.equal(isSafeJobUrl('https://www.linkedin.com/jobs/view/123'), true);
    assert.equal(isSafeJobUrl('https://www.naukri.com/job-listing/1'), true);
  });

  it('rejects javascript, http, and lookalike hosts', () => {
    assert.equal(isSafeJobUrl('javascript:alert(1)'), false);
    assert.equal(isSafeJobUrl('http://www.linkedin.com/jobs/view/1'), false);
    assert.equal(isSafeJobUrl('https://linkedin.com.evil.example/phish'), false);
    assert.equal(isSafeJobUrl('https://evil.example/jobs'), false);
    assert.equal(isSafeJobUrl(''), false);
    assert.equal(isSafeJobUrl(undefined), false);
  });
});

describe('parseSalary (Indian formats)', () => {
  it('reads Indian-grouped absolute amounts', () => {
    assert.deepEqual(
      jobNormalizationService.parseSalary('₹6,00,000 - ₹10,00,000'),
      { salaryMin: 600000, salaryMax: 1000000 },
    );
  });

  it('reads LPA ranges in lakhs', () => {
    assert.deepEqual(jobNormalizationService.parseSalary('₹12-18 LPA'), {
      salaryMin: 1200000,
      salaryMax: 1800000,
    });
  });

  it('scales k suffixes', () => {
    assert.deepEqual(jobNormalizationService.parseSalary('$120k'), {
      salaryMin: 120000,
      salaryMax: 120000,
    });
  });

  it('returns nulls for undisclosed salary', () => {
    assert.deepEqual(jobNormalizationService.parseSalary('Not Disclosed'), {
      salaryMin: null,
      salaryMax: null,
    });
  });
});

describe('sanitizePreferenceInput (enum gate)', () => {
  it('accepts valid enums', () => {
    const result = profileService.sanitizePreferenceInput({
      skills: ['react'],
      remotePreferences: ['remote'],
      employmentTypes: ['full_time'],
      seniority: 'entry',
    });
    assert.deepEqual(result.skills, ['react']);
    assert.deepEqual(result.remotePreferences, ['remote']);
    assert.equal(result.seniority, 'entry');
  });

  it('rejects invalid enum values instead of persisting them', () => {
    assert.throws(
      () =>
        profileService.sanitizePreferenceInput({
          remotePreferences: ['teleport'],
        }),
      /remote preference/,
    );
    assert.throws(
      () =>
        profileService.sanitizePreferenceInput({
          employmentTypes: ['forever'],
        }),
      /employment type/,
    );
    assert.throws(
      () => profileService.sanitizePreferenceInput({ seniority: 'legendary' }),
      /seniority/,
    );
  });
});

describe('normalizeScrapedJob salary and URL', () => {
  it('keeps the salary string and drops unsafe URLs', () => {
    const job = jobNormalizationService.normalizeScrapedJob(
      {
        job_title: 'Frontend Engineer',
        company_name: 'Example',
        job_location: 'Pune, India',
        salary: '₹12-18 LPA',
        job_link: 'javascript:alert(1)',
        description: 'Build React apps',
      },
      'linkedin',
    );
    assert.equal(job.salary, '₹12-18 LPA');
    assert.equal(job.salaryMin, 1200000);
    assert.equal(job.jobUrl, '');
  });
});
