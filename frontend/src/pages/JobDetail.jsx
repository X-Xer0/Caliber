import { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { Link, useLocation, useParams } from 'react-router-dom';
import { ArrowLeft, Bookmark, Check, Copy } from 'lucide-react';
import Header from '../components/Header';
import { formatSalary } from '../lib/format';
import { safeJobUrl } from '../lib/jobUrl';
import { postInteraction } from '../lib/interactions';
import { scrapeJobs } from '../lib/scrape';

export default function JobDetail() {
  const { id } = useParams();
  const location = useLocation();
  const [job, setJob] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const viewedRef = useRef(false);
  const copyTimerRef = useRef(null);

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
          if (!viewedRef.current) {
            viewedRef.current = true;
            postInteraction(loaded._id, 'viewed', true).catch(() => {});
          }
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

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const handleToggleSave = async () => {
    const nextActive = !job.isSaved;
    setSaving(true);
    try {
      await postInteraction(job._id, 'saved', nextActive);
      setJob(current => ({ ...current, isSaved: nextActive }));
    } catch (err) {
      console.error('Save interaction error:', err);
    } finally {
      setSaving(false);
    }
  };

  const handleApply = async () => {
    if (job.isApplied) return;
    try {
      await postInteraction(job._id, 'applied', true);
      setJob(current => ({ ...current, isApplied: true }));
    } catch (err) {
      console.error('Apply interaction error:', err);
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(applyUrl);
      setCopied(true);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const handleScrape = async source => {
    try {
      await scrapeJobs(source);
    } catch (err) {
      console.error('Scrape failed:', err);
    }
  };

  const applyUrl = job ? safeJobUrl(job.jobUrl) : '';
  const backTo = location.state?.from || '/jobs';
  const factLabel = 'text-[13px] font-semibold text-fade';
  const factValue = 'text-ink mt-0.5';

  return (
    <div className="min-h-screen">
      <Header onScrape={handleScrape} />
      <main id="main-content" className="max-w-[1200px] mx-auto px-4 py-8">
        <Link to={backTo} className="inline-flex items-center gap-1.5 text-pine font-medium text-sm hover:underline">
          <ArrowLeft size={16} aria-hidden="true" />
          Back to jobs
        </Link>

        {loading ? (
          <p role="status" className="text-fade mt-6">Loading job…</p>
        ) : error || !job ? (
          <p role="alert" className="text-danger mt-6">{error || 'Job not found.'}</p>
        ) : (
          <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_280px] lg:items-start">
            <article className="min-w-0">
              <h1 className="text-3xl font-bold text-ink leading-tight">{job.title}</h1>
              <p className="text-lg font-semibold text-ink mt-1">{job.company}</p>
              <p className="text-fade mt-1">
                {[job.location, job.employmentType?.replace('_', ' ')]
                  .filter(Boolean)
                  .join(' · ') || 'Location not specified'}
              </p>

              <dl className="sheet mt-6 px-5 py-4 grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div>
                  <dt className={factLabel}>Salary</dt>
                  <dd className={`${factValue} font-semibold tabular-nums`}>{formatSalary(job)}</dd>
                </div>
                <div>
                  <dt className={factLabel}>Source</dt>
                  <dd className={factValue}>{job.source || 'Unknown'}</dd>
                </div>
                <div>
                  <dt className={factLabel}>Posted</dt>
                  <dd className={factValue}>
                    {job.timePosted || (job.postedAt ? new Date(job.postedAt).toLocaleDateString() : 'Unknown')}
                  </dd>
                </div>
                <div>
                  <dt className={factLabel}>Role family</dt>
                  <dd className={factValue}>{job.roleFamily || 'Unknown'}</dd>
                </div>
                <div>
                  <dt className={factLabel}>Seniority</dt>
                  <dd className={factValue}>{job.seniority || 'unknown'}</dd>
                </div>
                <div>
                  <dt className={factLabel}>Applicants</dt>
                  <dd className={`${factValue} tabular-nums`}>
                    {job.numApplicants ?? 'Not shown'}
                  </dd>
                </div>
                <div>
                  <dt className={factLabel}>Experience</dt>
                  <dd className={factValue}>{job.experienceRequired || 'Not specified'}</dd>
                </div>
                <div>
                  <dt className={factLabel}>Location</dt>
                  <dd className={factValue}>{job.location || 'Not specified'}</dd>
                </div>
              </dl>

              {(job.skills || []).length > 0 && (
                <div className="mt-8">
                  <h2 className="text-[17px] font-bold text-ink mb-3">Skills</h2>
                  <div className="flex flex-wrap gap-2">
                    {job.skills.map(skill => (
                      <span
                        key={skill}
                        className="px-3 py-1 rounded bg-sheet border border-line text-ink text-sm"
                      >
                        {skill}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {job.description && (
                <div className="mt-8">
                  <h2 className="text-[17px] font-bold text-ink mb-3">Description</h2>
                  <p className="text-ink/90 whitespace-pre-wrap leading-relaxed max-w-[68ch]">
                    {job.description}
                  </p>
                </div>
              )}
            </article>

            <aside aria-label="Job actions" className="sheet p-5 lg:sticky lg:top-20">
              <p className="text-[13px] font-semibold text-fade">Salary</p>
              <p className="text-xl font-bold tabular-nums text-ink mb-4">{formatSalary(job)}</p>
              {applyUrl ? (
                <a
                  href={applyUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={handleApply}
                  className="btn-primary w-full py-2.5 mb-2"
                >
                  {job.isApplied ? (
                    <>
                      <Check size={16} aria-hidden="true" /> Applied — view posting
                    </>
                  ) : (
                    'Apply now'
                  )}
                </a>
              ) : (
                <span className="btn-secondary w-full py-2.5 mb-2 opacity-60 cursor-not-allowed">
                  Link unavailable
                </span>
              )}
              <button
                type="button"
                onClick={handleToggleSave}
                disabled={saving}
                className="btn-secondary w-full py-2.5 mb-2"
              >
                <Bookmark
                  size={16}
                  aria-hidden="true"
                  className={job.isSaved ? 'text-pine' : ''}
                  fill={job.isSaved ? 'currentColor' : 'none'}
                />
                {saving ? 'Saving…' : job.isSaved ? 'Saved' : 'Save job'}
              </button>
              {applyUrl && (
                <button type="button" onClick={handleCopyLink} className="btn-secondary w-full py-2.5">
                  {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
                  {copied ? 'Copied' : 'Copy link'}
                </button>
              )}
            </aside>
          </div>
        )}
      </main>
    </div>
  );
}
