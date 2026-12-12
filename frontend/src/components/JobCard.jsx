import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
    MapPin,
    Briefcase,
    Clock,
    DollarSign,
    ExternalLink,
    Building2,
    Users,
    RefreshCw,
    Bookmark,
    Check,
    Copy,
} from 'lucide-react';
import { formatSalary } from '../lib/format';
import { safeJobUrl } from '../lib/jobUrl';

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
    const [copied, setCopied] = useState(false);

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
    const formatDate = (dateString) => {
        if (!dateString) return 'Recently Added';
        const date = new Date(dateString);
        const today = new Date();
        const diffTime = Math.abs(today - date);
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

        if (diffDays === 0) return 'Today';
        if (diffDays === 1) return 'Yesterday';
        if (diffDays < 7) return `${diffDays}d ago`;
        if (diffDays < 30) return `${Math.floor(diffDays / 7)}w ago`;
        return date.toLocaleDateString();
    };

    const formatApplicants = (num) => {
        if (!num || num === 0) return 'N/A';
        if (num >= 1000) return `${(num / 1000).toFixed(1)}k`;
        return num.toString();
    };

    const getSourceColor = (source) => {
        const colors = {
            linkedin: 'bg-accent/20 text-accent border-accent/30',
            naukri: 'bg-accent/20 text-accent border-accent/30',
            default: 'bg-slate-800 text-slate-300 border-slate-700'
        };
        return colors[source?.toLowerCase()] || colors.default;
    };

    // Get job URL from backend field (https LinkedIn/Naukri hosts only)
    const jobUrl = safeJobUrl(job.jobUrl);
    const recommendationReasons = recommendation?.reasons || job.recommendation?.reasons || [];
    const recommendationScore = recommendation?.score ?? job.recommendation?.score;

    return (
        <div ref={cardRef} className="bg-slate-900 border border-slate-800 rounded-lg shadow-md hover:shadow-lg transition-all duration-300 p-4 animate-slide-up">
            <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
                {/* Main Content */}
                <div className="lg:col-span-3">
                    <div className="flex items-start justify-between gap-4">
                        <div className="flex-1">
                            {/* Job Title */}
                            <h3 className="text-xl font-bold text-slate-100 hover:text-accent transition-colors leading-tight">
                                <Link to={`/jobs/${job._id}`} className="hover:text-accent">
                                    {job.title || job.job_title || 'Job Title Not Available'}
                                </Link>
                            </h3>

                            {/* Company Name */}
                            <div className="flex items-center gap-2 mt-2">
                                <Building2 size={16} className="text-slate-500" />
                                <p className="text-slate-300 font-semibold">
                                    {job.company || job.company_name || 'Company Not Specified'}
                                </p>
                            </div>

                            {/* Details Grid */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4 text-sm">
                                {/* Location - Always show with fallback */}
                                <div className="flex items-center gap-2 text-slate-400">
                                    <MapPin size={16} className="text-accent flex-shrink-0" />
                                    <span className="line-clamp-1">
                                        {job.location || 'Location Not Specified'}
                                    </span>
                                </div>

                                {/* Salary - Always show with fallback */}
                                <div className="flex items-center gap-2 text-slate-400">
                                    <DollarSign size={16} className="text-accent flex-shrink-0" />
                                    <span className="line-clamp-1">
                                        {formatSalary(job)}
                                    </span>
                                </div>

                                {/* Number of Applicants - Show for LinkedIn jobs */}
                                {job.numApplicants !== undefined && job.numApplicants !== null && (
                                    <div className="flex items-center gap-2 text-slate-400">
                                        <Users size={16} className="text-accent flex-shrink-0" />
                                        <span className="line-clamp-1">
                                            {formatApplicants(job.numApplicants)} applicants
                                        </span>
                                    </div>
                                )}

                                {/* Time Posted - Backend field */}
                                {job.timePosted && (
                                    <div className="flex items-center gap-2 text-slate-400">
                                        <Clock size={16} className="text-accent flex-shrink-0" />
                                        <span className="line-clamp-1">{job.timePosted}</span>
                                    </div>
                                )}

                                {/* Experience if available */}
                                {job.experienceRequired && (
                                    <div className="flex items-center gap-2 text-slate-400">
                                        <Briefcase size={16} className="text-accent flex-shrink-0" />
                                        <span className="line-clamp-1">{job.experienceRequired}</span>
                                    </div>
                                )}

                                {/* Last Updated */}
                                {job.updatedAt && (
                                    <div className="flex items-center gap-2 text-slate-400">
                                        <RefreshCw size={16} className="text-accent flex-shrink-0" />
                                        <span className="line-clamp-1">Updated {formatDate(job.updatedAt)}</span>
                                    </div>
                                )}
                            </div>

                            {/* Description */}
                            {job.description && (
                                <p className="text-slate-400 text-sm mt-3 line-clamp-2">
                                    {job.description}
                                </p>
                            )}

                            {recommendationReasons.length > 0 && (
                                <div className="flex flex-wrap gap-2 mt-4">
                                    {recommendationScore !== undefined && (
                                        <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-accent/15 text-accent border border-accent/30">
                                            Match {(recommendationScore * 100).toFixed(0)}%
                                        </span>
                                    )}
                                    {recommendationReasons.map(reason => (
                                        <span
                                            key={reason}
                                            className="inline-flex items-center px-3 py-1 rounded-full text-xs font-medium bg-slate-950 text-slate-300 border border-slate-800"
                                        >
                                            {reason}
                                        </span>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {/* Right Side Actions */}
                <div className="lg:col-span-1 flex flex-col gap-3 sm:items-start lg:items-end">
                    {/* Source Badge */}
                    <div className="flex items-center gap-2">
                        <span className={`inline-block px-4 py-1.5 rounded-full text-xs font-semibold uppercase tracking-wide border ${getSourceColor(job.source)}`}>
                            {job.source || 'Unknown'}
                        </span>
                    </div>

                    {typeof onSave === 'function' && (
                        <button
                            type="button"
                            onClick={() => onSave(job)}
                            disabled={saving}
                            className="w-full lg:w-auto px-6 py-3 bg-slate-950 border border-slate-700 text-slate-200 rounded-lg text-sm hover:bg-slate-800 transition-colors flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            {job.isSaved ? (
                                <>
                                    <Check size={16} />
                                    Saved
                                </>
                            ) : (
                                <>
                                    <Bookmark size={16} />
                                    Save Job
                                </>
                            )}
                        </button>
                    )}

                    {jobUrl && (
                        <button
                            type="button"
                            onClick={async () => {
                                try {
                                    await navigator.clipboard.writeText(jobUrl);
                                    setCopied(true);
                                    setTimeout(() => setCopied(false), 2000);
                                } catch {
                                    setCopied(false);
                                }
                            }}
                            className="w-full lg:w-auto px-6 py-3 bg-slate-950 border border-slate-700 text-slate-200 rounded-lg text-sm hover:bg-slate-800 transition-colors flex items-center justify-center gap-2"
                        >
                            {copied ? <Check size={16} /> : <Copy size={16} />}
                            {copied ? 'Copied' : 'Copy link'}
                        </button>
                    )}

                    {/* Apply Button */}
                    {jobUrl ? (
                        <a
                            href={jobUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => onApply?.(job)}
                            className="auth-button flex items-center justify-center gap-2 text-sm w-full lg:w-auto px-6 py-3"
                        >
                            Apply Now
                            <ExternalLink size={16} />
                        </a>
                    ) : (
                        <button
                            disabled
                            className="px-6 py-3 bg-slate-800 border border-slate-700 text-slate-500 rounded-lg text-sm opacity-50 cursor-not-allowed w-full lg:w-auto"
                            title="Job URL not available"
                        >
                            Link N/A
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
}
