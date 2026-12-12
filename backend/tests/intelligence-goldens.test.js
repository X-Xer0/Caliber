import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import jobNormalizationService from '../src/services/jobNormalizationService.js';
import { escapeCsvCell } from '../../frontend/src/lib/csv.js';
import { formatSalary } from '../../frontend/src/lib/format.js';
import { parseTimePosted } from '../../frontend/src/lib/timePosted.js';

const inferSeniority = text =>
  jobNormalizationService.inferSeniority({
    title: text,
    experienceRequired: '',
    description: '',
  });

describe('inferSeniority goldens (JS job normalization)', () => {
  it('does not read "international" as an internship', () => {
    assert.equal(inferSeniority('International sales manager opening'), 'unknown');
  });

  it('reads a senior title as senior even with a mid years keyword', () => {
    assert.equal(inferSeniority('Senior engineer with 2+ years of experience'), 'senior');
  });

  it('still detects junior and real internships', () => {
    assert.equal(inferSeniority('Junior developer wanted'), 'junior');
    assert.equal(inferSeniority('Software engineering intern role'), 'internship');
  });

  it('falls back to unknown without signal', () => {
    assert.equal(inferSeniority('assistant needed soon'), 'unknown');
  });
});

describe('parsePostedAt agreement (backend vs frontend helper)', () => {
  const base = new Date('2026-03-31T12:00:00.000Z');

  it('agrees on calendar months', () => {
    const backend = jobNormalizationService.parsePostedAt('2 months ago', base);
    const frontend = parseTimePosted('2 months ago', base);
    assert.equal(new Date(frontend).toISOString(), backend.toISOString());
  });

  it('agrees on years and days', () => {
    for (const label of ['1 years ago', '3 days ago', '5 hours ago']) {
      const backend = jobNormalizationService.parsePostedAt(label, base);
      const frontend = parseTimePosted(label, base);
      assert.equal(new Date(frontend).toISOString(), backend.toISOString(), label);
    }
  });
});

describe('CSV escaping goldens (frontend helper)', () => {
  it('double-quotes embedded quotes', () => {
    assert.equal(escapeCsvCell('a"b'), '"a""b"');
  });

  it('prefixes formula-leading cells', () => {
    assert.equal(escapeCsvCell('=2+5'), '"\'=2+5"');
    assert.equal(escapeCsvCell('@SUM(A1)'), '"\'@SUM(A1)"');
    assert.equal(escapeCsvCell('-10'), '"\'-10"');
  });

  it('leaves plain cells quoted but unchanged', () => {
    assert.equal(escapeCsvCell('Pune'), '"Pune"');
    assert.equal(escapeCsvCell(''), '""');
    assert.equal(escapeCsvCell(null), '""');
  });
});

describe('formatSalary goldens (frontend helper)', () => {
  it('formats lakh ranges from parsed amounts', () => {
    assert.equal(formatSalary({ salaryMin: 1200000, salaryMax: 1800000 }), '₹12–18 LPA');
    assert.equal(formatSalary({ salaryMin: 600000, salaryMax: null }), '₹6 LPA');
  });

  it('prefers stored salary text', () => {
    assert.equal(formatSalary({ salary: '₹6-10 LPA', salaryMin: 1 }), '₹6-10 LPA');
  });

  it('falls back to undisclosed', () => {
    assert.equal(formatSalary({}), 'Not disclosed');
    assert.equal(formatSalary({ salary: 'Not Disclosed' }), 'Not disclosed');
  });
});
