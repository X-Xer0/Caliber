// Mirror of the backend isSafeJobUrl rule: only https links on LinkedIn or
// Naukri hosts may render as anchors. Scraped data is untrusted input.
const ALLOWED_HOSTS = ['linkedin.com', 'naukri.com'];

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
  return ALLOWED_HOSTS.some(
    allowed => host === allowed || host.endsWith(`.${allowed}`),
  );
}

export function safeJobUrl(value) {
  return isSafeJobUrl(value) ? value.trim() : '';
}
