import axios from 'axios';

// Fire-and-forget scrape used by header buttons on pages without
// their own scrape flow (Profile, Saved, JobDetail).
export function scrapeJobs(source) {
  return axios.post(`/api/scrape/${source}`, {
    keyword: 'developer',
    location: 'India',
  });
}
