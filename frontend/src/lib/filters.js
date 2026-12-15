// One filter shape for every jobs list. EMPTY_FILTERS is the single
// reset value; hasActiveFilters checks all nine fields.
export const EMPTY_FILTERS = {
  company: '',
  location: '',
  source: 'all',
  roleFamily: '',
  remoteType: '',
  employmentType: '',
  seniority: '',
  salaryMin: '',
  salaryMax: '',
};

export function hasActiveFilters(filters) {
  return Boolean(
    filters.company ||
      filters.location ||
      (filters.source && filters.source !== 'all') ||
      filters.roleFamily ||
      filters.remoteType ||
      filters.employmentType ||
      filters.seniority ||
      filters.salaryMin ||
      filters.salaryMax,
  );
}

// Client-side predicates shared by JobsHome and Dashboard. Salary
// ranges overlap: min filters on salaryMax, max filters on salaryMin.
export function applyJobFilters(jobs, filters, searchTerm = '') {
  let filtered = jobs;

  if (searchTerm) {
    const needle = searchTerm.toLowerCase();
    filtered = filtered.filter(
      job =>
        job.title?.toLowerCase().includes(needle) ||
        job.company?.toLowerCase().includes(needle),
    );
  }

  if (filters.company) {
    const needle = filters.company.toLowerCase();
    filtered = filtered.filter(job =>
      (job.company || '').toLowerCase().includes(needle),
    );
  }

  if (filters.location) {
    const needle = filters.location.toLowerCase();
    filtered = filtered.filter(job =>
      (job.location || '').toLowerCase().includes(needle),
    );
  }

  if (filters.source && filters.source !== 'all') {
    const wanted = filters.source.toLowerCase();
    filtered = filtered.filter(job => job.source?.toLowerCase() === wanted);
  }

  if (filters.roleFamily) {
    filtered = filtered.filter(job => job.roleFamily === filters.roleFamily);
  }

  if (filters.remoteType) {
    filtered = filtered.filter(job => job.remoteType === filters.remoteType);
  }

  if (filters.employmentType) {
    filtered = filtered.filter(job => job.employmentType === filters.employmentType);
  }

  if (filters.seniority) {
    filtered = filtered.filter(job => job.seniority === filters.seniority);
  }

  const salaryMinValue = Number(filters.salaryMin);
  if (filters.salaryMin && Number.isFinite(salaryMinValue)) {
    filtered = filtered.filter(
      job => typeof job.salaryMax === 'number' && job.salaryMax >= salaryMinValue,
    );
  }

  const salaryMaxValue = Number(filters.salaryMax);
  if (filters.salaryMax && Number.isFinite(salaryMaxValue)) {
    filtered = filtered.filter(
      job => typeof job.salaryMin === 'number' && job.salaryMin <= salaryMaxValue,
    );
  }

  return filtered;
}
