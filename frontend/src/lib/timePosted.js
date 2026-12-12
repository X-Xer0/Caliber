// Relative posted-time parsing for sorting. Month/year offsets use
// calendar arithmetic, matching backend parsePostedAt exactly; other
// units use fixed durations. Returns epoch milliseconds (0 if unknown).
export function parseTimePosted(timePosted, nowInput = new Date()) {
  if (!timePosted) return 0;

  const directDate = new Date(timePosted);
  if (!Number.isNaN(directDate.getTime())) {
    return directDate.getTime();
  }

  const now = new Date(nowInput);
  const timeString = String(timePosted).toLowerCase().trim();
  const match = timeString.match(
    /(\d+)\s*(minute|hour|day|week|month|year)s?\s*ago/,
  );

  if (match) {
    const value = Number.parseInt(match[1], 10);
    const unit = match[2];

    if (unit === 'month') {
      const shifted = new Date(now);
      shifted.setMonth(shifted.getMonth() - value);
      return shifted.getTime();
    }
    if (unit === 'year') {
      const shifted = new Date(now);
      shifted.setFullYear(shifted.getFullYear() - value);
      return shifted.getTime();
    }

    const milliseconds = {
      minute: 60 * 1000,
      hour: 60 * 60 * 1000,
      day: 24 * 60 * 60 * 1000,
      week: 7 * 24 * 60 * 60 * 1000,
    };
    return now.getTime() - value * (milliseconds[unit] || 0);
  }

  if (timeString.includes('just now') || timeString.includes('today')) {
    return now.getTime();
  }

  if (timeString.includes('yesterday')) {
    return now.getTime() - 24 * 60 * 60 * 1000;
  }

  return 0;
}
