import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Bookmark, Check } from 'lucide-react';
import { formatSalary } from '../lib/format';
import { safeJobUrl } from '../lib/jobUrl';
import { parseTimePosted } from '../lib/timePosted';

const SOURCE_LABELS = { linkedin: 'LinkedIn', naukri: 'Naukri' };

function sourceLabel(source) {
  return SOURCE_LABELS[source?.toLowerCase()] || source || 'Unknown';
}

function formatRelative(dateString, now) {
  if (!dateString) return 'Recently added';
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return 'Recently added';
  const diffDays = Math.floor((now - date.getTime()) / 86400000);
  if (diffDays <= 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return `${diffDays}d ago`;
  if (diffDays < 30) return `${Math.floor(diffDays / 7)}w ago`;
  return date.toLocaleDateString();
}

function formatApplicants(num) {
  if (!num || num === 0) return 'N/A';
  if (num >= 1000) return `${(num / 1000).toFixed(1)}k`;
  return num.toString();
}

const SCORED_COLS = 'lg:grid-cols-[64px_minmax(0,1fr)_150px_90px_110px_160px]';
const PLAIN_COLS = 'lg:grid-cols-[minmax(0,1fr)_150px_90px_110px_160px]';

// Column header for a listing sheet. Desktop only; mobile rows stack.
// `scored` sheets (recommendations) carry the 64px score gutter column.
export function JobSheetHeader({ scored = false }) {
  return (
    <div
      aria-hidden="true"
      className={`hidden lg:grid ${scored ? SCORED_COLS : PLAIN_COLS} gap-4 px-4 py-2.5 border-b border-line bg-paper text-[13px] font-semibold text-fade`}
    >
      {scored && <span />}
      <span>Job</span>
      <span className="text-right">Salary</span>
      <span>Posted</span>
      <span>Source</span>
      <span />
    </div>
  );
}

export default function JobCard({
  job,
  recommendation = null,
  onSave = null,
  onApply = null,
  onView = null,
  saving = false,
}) {
  const cardRef = useRef(null);
  const viewedRef = useRef(false);
  const location = useLocation();
  const [now] = useState(() => Date.now());

  useEffect(() => {
    if (typeof onView !== 'function' || !cardRef.current) return undefined;

    const observer = new IntersectionObserver(
      entries => {
        entries.forEach(entry => {
          if (entry.isIntersecting && !viewedRef.current) {
            viewedRef.current = true;
            onView(job);
            observer.disconnect();
          }
        });
      },
      { threshold: 0.4 },
    );

    observer.observe(cardRef.current);
    return () => observer.disconnect();
  }, [job, onView]);

  const jobUrl = safeJobUrl(job.jobUrl);
  const score = recommendation?.score ?? job.recommendation?.score;
  const reasons = recommendation?.reasons || job.recommendation?.reasons || [];
  const scorePct = score === undefined || score === null ? null : Math.round(score * 100);
  const salary = formatSalary(job);
  const salaryKnown = salary !== 'Not disclosed';
  const postedText = job.timePosted || formatRelative(job.updatedAt || job.postedAt, now);
  const postedMs = parseTimePosted(job.timePosted || job.postedAt || job.updatedAt);
  const isFresh = postedMs > 0 && now - postedMs >= 0 && now - postedMs <= 48 * 3600000;
  const label = sourceLabel(job.source);
  const isLinkedIn = job.source?.toLowerCase() === 'linkedin';

  const sourceNode = isLinkedIn ? (
    <span className="font-semibold text-li">{label}</span>
  ) : (
    <span className="font-semibold text-ink border-l-[3px] border-marker pl-2">{label}</span>
  );

  const metaBits = [
    job.location || 'Location not specified',
    ...(job.skills || []).slice(0, 4),
    job.experienceRequired || null,
    job.numApplicants !== undefined && job.numApplicants !== null
      ? `${formatApplicants(job.numApplicants)} applicants`
      : null,
  ].filter(Boolean);

  const scored = scorePct !== null;

  return (
    <article ref={cardRef} className="border-b border-line last:border-b-0 hover:bg-paper transition-colors">
      <div className={`flex lg:grid ${scored ? SCORED_COLS : PLAIN_COLS} items-start lg:items-center gap-3 lg:gap-4 px-4 py-3`}>
        {/* Score gutter: only recommendation rows carry one. */}
        {scored && (
          <div className="w-11 shrink-0 lg:w-auto pt-0.5 lg:pt-0">
            <div className="text-[20px] leading-6 font-bold tabular-nums text-pine">
              {scorePct}%
            </div>
            <div className="h-[3px] mt-1 rounded bg-line">
              <div className="h-full rounded bg-marker" style={{ width: `${scorePct}%` }} />
            </div>
          </div>
        )}

        <div className="min-w-0 flex-1">
          <h3 className="text-[17px] leading-snug font-bold text-ink">
            <Link
              to={`/jobs/${job._id}`}
              state={{ from: location.pathname }}
              className="hover:text-pine hover:underline"
            >
              {job.title || job.job_title || 'Job title not available'}
            </Link>
          </h3>
          <p className="text-sm font-semibold text-ink mt-0.5">
            {job.company || job.company_name || 'Company not specified'}
          </p>
          <p className="text-[13px] text-fade truncate mt-0.5">{metaBits.join(' · ')}</p>
          {reasons.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mt-2">
              {reasons.slice(0, 3).map(reason => (
                <span
                  key={reason}
                  className="px-2 py-0.5 rounded text-[13px] bg-paper border border-line text-fade"
                >
                  {reason}
                </span>
              ))}
            </div>
          )}
        </div>

        <div
          className={`hidden lg:block text-right tabular-nums ${
            salaryKnown ? 'text-[15px] font-bold text-ink' : 'text-sm text-fade'
          }`}
        >
          {salary}
        </div>
        <div className="hidden lg:flex items-center gap-1.5 text-[13px] text-fade">
          {isFresh && <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-marker shrink-0" />}
          <span className="truncate">{postedText}</span>
        </div>
        <div className="hidden lg:block text-sm">{sourceNode}</div>

        <div className="flex shrink-0 items-center gap-2 ml-auto lg:ml-0">
          {typeof onSave === 'function' && (
            <button
              type="button"
              onClick={() => onSave(job)}
              disabled={saving}
              aria-label={job.isSaved ? 'Remove from saved jobs' : 'Save job'}
              title={job.isSaved ? 'Saved' : 'Save job'}
              className="relative p-2.5 rounded-md border border-line bg-sheet text-fade hover:text-ink disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              <Bookmark
                size={16}
                aria-hidden="true"
                className={job.isSaved ? 'text-pine' : ''}
                fill={job.isSaved ? 'currentColor' : 'none'}
              />
              {job.isSaved && (
                <span aria-hidden="true" className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-marker" />
              )}
            </button>
          )}
          {jobUrl ? (
            <a
              href={jobUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => onApply?.(job)}
              className="btn-primary px-3 py-2 whitespace-nowrap"
            >
              {job.isApplied ? (
                <>
                  <Check size={16} aria-hidden="true" /> Applied
                </>
              ) : (
                'Apply'
              )}
            </a>
          ) : (
            <button
              disabled
              className="btn-secondary px-3 py-2 whitespace-nowrap opacity-60 cursor-not-allowed"
              title="Job link not available"
            >
              Link N/A
            </button>
          )}
        </div>
      </div>

      {/* Mobile meta row: salary, posted, source under the title block. */}
      <div className={`lg:hidden flex flex-wrap items-center gap-x-3 gap-y-1 px-4 pb-3 ${scored ? 'pl-[68px]' : ''} text-[13px] text-fade`}>
        <span className={`tabular-nums ${salaryKnown ? 'font-bold text-ink' : ''}`}>{salary}</span>
        <span className="inline-flex items-center gap-1.5">
          {isFresh && <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-marker" />}
          {postedText}
        </span>
        {sourceNode}
      </div>
    </article>
  );
}
