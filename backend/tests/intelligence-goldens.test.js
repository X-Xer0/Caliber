import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { escapeCsvCell } from '../../frontend/src/lib/csv.js';
import { formatSalary } from '../../frontend/src/lib/format.js';
import { parseTimePosted } from '../../frontend/src/lib/timePosted.js';

// Seniority, salary parsing, posted-at, and full job normalization are
// owned by the Rust caliber-normalize goldens
// (crates/caliber-normalize/tests/golden.rs); the former JS-side pins
// moved there when the JS implementation was retired.

describe('parseTimePosted (frontend calendar arithmetic)', () => {
  const base = new Date('2026-03-31T12:00:00.000Z');

  it('subtracts calendar months and years', () => {
    assert.equal(
      new Date(parseTimePosted('2 months ago', base)).toISOString(),
      '2026-01-31T12:00:00.000Z',
    );
    assert.equal(
      new Date(parseTimePosted('1 years ago', base)).toISOString(),
      '2025-03-31T12:00:00.000Z',
    );
  });

  it('subtracts days and hours', () => {
    assert.equal(
      new Date(parseTimePosted('3 days ago', base)).toISOString(),
      '2026-03-28T12:00:00.000Z',
    );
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
