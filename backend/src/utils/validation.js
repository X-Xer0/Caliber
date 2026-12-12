import AppError from './appError.js';

const MAX_KEYWORD_LENGTH = 100;
const MAX_QUERY_STRING_LENGTH = 200;

function singleLine(value, maxLength) {
  return String(value).replace(/[\r\n]+/g, ' ').trim().slice(0, maxLength);
}

export function requireKeyword(value) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new AppError('Keyword is required', 400);
  }
  const keyword = value.trim();
  if (keyword.length > MAX_KEYWORD_LENGTH) {
    throw new AppError(`Keyword must be at most ${MAX_KEYWORD_LENGTH} characters`, 400);
  }
  return keyword;
}

export function optionalLocation(value) {
  if (value === undefined || value === null || value === '') {
    return undefined;
  }
  if (typeof value !== 'string') {
    throw new AppError('Location must be text', 400);
  }
  const location = value.trim();
  if (location.length > MAX_KEYWORD_LENGTH) {
    throw new AppError(`Location must be at most ${MAX_KEYWORD_LENGTH} characters`, 400);
  }
  return location || undefined;
}

export function parseMaxPages(value) {
  if (value === undefined || value === null || value === '') {
    return 1;
  }
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 3) {
    throw new AppError('maxPages must be an integer between 1 and 3', 400);
  }
  return parsed;
}

export function parseDaysOld(value) {
  if (value === undefined || value === null || value === '') {
    return 30;
  }
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 365) {
    throw new AppError('daysOld must be an integer between 1 and 365', 400);
  }
  return parsed;
}

export function parsePage(value) {
  if (value === undefined || value === null || value === '') {
    return 1;
  }
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) {
    throw new AppError('page must be a positive integer', 400);
  }
  return parsed;
}

export function parseSalaryRange(value, name) {
  if (value === undefined || value === null || value === '') {
    return undefined;
  }
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) {
    throw new AppError(`${name} must be a non-negative amount`, 400);
  }
  return Math.trunc(parsed);
}

export function parseLimit(value, fallback = 60) {
  if (value === undefined || value === null || value === '') {
    return fallback;
  }
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    throw new AppError('limit must be a number', 400);
  }
  return Math.max(1, Math.min(200, Math.trunc(parsed)));
}

// Query values must be plain strings. Objects (for example from bracketed
// query keys) are rejected instead of reaching MongoDB as operators.
export function stringQuery(value, name) {
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value !== 'string') {
    throw new AppError(`${name} must be text`, 400);
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return undefined;
  }
  if (trimmed.length > MAX_QUERY_STRING_LENGTH) {
    throw new AppError(`${name} is too long`, 400);
  }
  return trimmed;
}

const ALLOWED_URL_HOSTS = ['linkedin.com', 'naukri.com'];

export function isSafeJobUrl(value) {
  if (typeof value !== 'string' || !value.trim()) {
    return false;
  }
  let url;
  try {
    url = new URL(value.trim());
  } catch {
    return false;
  }
  if (url.protocol !== 'https:') {
    return false;
  }
  const host = url.hostname.toLowerCase();
  return ALLOWED_URL_HOSTS.some(
    allowed => host === allowed || host.endsWith(`.${allowed}`),
  );
}

export function safeLogText(value, maxLength = 120) {
  if (value === undefined || value === null) {
    return '';
  }
  return singleLine(value, maxLength);
}
