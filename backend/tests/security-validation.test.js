import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  isSafeJobUrl,
  parseDaysOld,
  parseLimit,
  parseMaxPages,
  parsePage,
  parseSalaryRange,
  requireKeyword,
  stringQuery,
} from '../src/utils/validation.js';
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

describe('parseSalaryRange (salary facet gate)', () => {
  it('accepts absent and valid amounts', () => {
    assert.equal(parseSalaryRange(undefined, 'salaryMin'), undefined);
    assert.equal(parseSalaryRange('1200000', 'salaryMin'), 1200000);
    assert.equal(parseSalaryRange('0', 'salaryMax'), 0);
  });

  it('rejects negatives and non-numeric values', () => {
    for (const bad of ['-5', 'abc', '1e999']) {
      assert.throws(() => parseSalaryRange(bad, 'salaryMin'), /salaryMin/, `value ${bad}`);
    }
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

// Salary parsing pins moved to the Rust caliber-normalize goldens
// (crates/caliber-normalize/tests/golden.rs) with the JS retirement.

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

// Full normalizeScrapedJob pins (salary string kept, unsafe URL dropped,
// Indian-format parsing) live in the Rust normalization goldens.
