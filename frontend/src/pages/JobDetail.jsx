import { useEffect, useState } from 'react';
import axios from 'axios';
import { Link, useParams } from 'react-router-dom';
import Header from '../components/Header';
import { formatSalary } from '../lib/format';
import { safeJobUrl } from '../lib/jobUrl';
import '../App.css';

export default function JobDetail() {
  const { id } = useParams();
  const [job, setJob] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const load = async () => {
      try {
        const [jobResponse, libraryResponse] = await Promise.all([
          axios.get(`/api/jobs/${id}`),
          axios.get('/api/profile/saved').catch(() => null),
        ]);
        if (jobResponse.data.success) {
          const loaded = jobResponse.data.data;
          const library = libraryResponse?.data?.data;
          const savedIds = new Set((library?.saved || []).map(item => item.job._id));
          const appliedIds = new Set((library?.applied || []).map(item => item.job._id));
          setJob({
            ...loaded,
            isSaved: savedIds.has(loaded._id),
            isApplied: appliedIds.has(loaded._id),
          });
        } else {
          setError('Job not found.');
        }
      } catch (err) {
        console.error('Failed to load job:', err);
        setError('Failed to load this job.');
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [id]);

  const postInteraction = async (type, active) => {
    await axios.post('/api/profile/interactions', {
      jobId: job._id,
      type,
      active,
    });
  };

  const handleToggleSave = async () => {
    const nextActive = !job.isSaved;
    try {
      await postInteraction('saved', nextActive);
      setJob(current => ({ ...current, isSaved: nextActive }));
    } catch (err) {
      console.error('Save interaction error:', err);
    }
  };

  const handleApply = async () => {
    if (job.isApplied) return;
    try {
      await postInteraction('applied', true);
      setJob(current => ({ ...current, isApplied: true }));
    } catch (err) {
      console.error('Apply interaction error:', err);
    }
  };

  const handleScrape = async source => {
    try {
      await axios.post(`/api/scrape/${source}`, {
        keyword: 'developer',
        location: 'India',
      });
    } catch (err) {
      console.error('Scrape failed:', err);
    }
  };

  const applyUrl = job ? safeJobUrl(job.jobUrl) : '';

  return (
    <div className="min-h-screen bg-slate-950">
      <Header onScrape={handleScrape} />
      <main className="max-w-4xl mx-auto px-4 py-8">
        <Link to="/jobs" className="text-accent hover:underline text-sm">
          ← Back to jobs
        </Link>

        {loading ? (
          <p className="text-slate-400 mt-6">Loading job…</p>
        ) : error || !job ? (
          <p className="text-red-300 mt-6">{error || 'Job not found.'}</p>
        ) : (
          <article className="mt-6 bg-slate-900 border border-slate-800 rounded-lg p-6">
            <h1 className="text-3xl font-bold text-slate-100">{job.title}</h1>
            <p className="text-slate-300 font-semibold mt-1">{job.company}</p>

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-6 text-sm">
              <div>
                <dt className="text-slate-500">Location</dt>
                <dd className="text-slate-200">{job.location || 'Not specified'}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Salary</dt>
                <dd className="text-slate-200">{formatSalary(job)}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Source</dt>
                <dd className="text-slate-200">{job.source || 'Unknown'}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Posted</dt>
                <dd className="text-slate-200">
                  {job.timePosted || (job.postedAt ? new Date(job.postedAt).toLocaleDateString() : 'Unknown')}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Role family</dt>
                <dd className="text-slate-200">{job.roleFamily || 'Unknown'}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Seniority / type</dt>
                <dd className="text-slate-200">
                  {job.seniority || 'unknown'} · {job.employmentType || 'unknown'} · {job.remoteType || 'unknown'}
                </dd>
              </div>
            </dl>

            {(job.skills || []).length > 0 && (
              <div className="mt-6">
                <h2 className="text-sm font-semibold text-slate-300 mb-2">Skills</h2>
                <div className="flex flex-wrap gap-2">
                  {job.skills.map(skill => (
                    <span
                      key={skill}
                      className="px-3 py-1 rounded-full bg-slate-800 border border-slate-700 text-slate-200 text-sm"
                    >
                      {skill}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {job.description && (
              <div className="mt-6">
                <h2 className="text-sm font-semibold text-slate-300 mb-2">Description</h2>
                <p className="text-slate-300 whitespace-pre-wrap leading-relaxed">
                  {job.description}
                </p>
              </div>
            )}

            <div className="flex flex-wrap gap-3 mt-8">
              <button
                type="button"
                onClick={handleToggleSave}
                className="px-6 py-3 bg-slate-950 border border-slate-700 text-slate-200 rounded-lg hover:bg-slate-800 transition-colors"
              >
                {job.isSaved ? 'Saved ✓' : 'Save job'}
              </button>
              {applyUrl ? (
                <a
                  href={applyUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={handleApply}
                  className="auth-button px-6 py-3"
                >
                  {job.isApplied ? 'Applied — view posting' : 'Apply now'}
                </a>
              ) : (
                <span className="px-6 py-3 bg-slate-800 border border-slate-700 text-slate-500 rounded-lg">
                  Link unavailable
                </span>
              )}
            </div>
          </article>
        )}
      </main>
    </div>
  );
}
