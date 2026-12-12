// Salary display: prefer the stored salary text, otherwise format the
// parsed min/max amounts (absolute rupees; lakh-scale values read as LPA).
function trimNumber(value) {
  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}

function formatAmount(value) {
  if (value >= 100000) {
    return `₹${trimNumber(value / 100000)} LPA`;
  }
  return `₹${value}`;
}

export function formatSalary(job) {
  const raw = String(job?.salary || '').trim();
  if (raw && raw.toLowerCase() !== 'not disclosed') {
    return raw;
  }

  const min = job?.salaryMin;
  const max = job?.salaryMax;
  const hasMin = typeof min === 'number' && Number.isFinite(min);
  const hasMax = typeof max === 'number' && Number.isFinite(max);

  if (!hasMin && !hasMax) {
    return 'Not disclosed';
  }
  if (hasMin && hasMax && min !== max) {
    if (min >= 100000 && max >= 100000) {
      return `₹${trimNumber(min / 100000)}–${trimNumber(max / 100000)} LPA`;
    }
    return `${formatAmount(min)} – ${formatAmount(max)}`;
  }
  return formatAmount(hasMin ? min : max);
}
