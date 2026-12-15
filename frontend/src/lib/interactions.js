import axios from 'axios';

// Single POST for saved/applied/viewed interactions. Callers keep
// their own state sync and error handling around this call.
export function postInteraction(jobId, type, active) {
  return axios.post('/api/profile/interactions', { jobId, type, active });
}
