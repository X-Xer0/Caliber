import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
    Search,
    Briefcase,
    Zap,
    Filter,
    Download,
    X,
    CheckCircle,
} from 'lucide-react';
import axios from 'axios';
import Header from '../components/Header';
import JobCard, { JobSheetHeader } from '../components/JobCard';
import FilterPanel from '../components/FilterPanel';
import { downloadCsv } from '../lib/csv';
import { formatSalary } from '../lib/format';
import { safeJobUrl } from '../lib/jobUrl';
import { parseTimePosted } from '../lib/timePosted';
import { EMPTY_FILTERS, hasActiveFilters as filtersActive, applyJobFilters } from '../lib/filters';
import { postInteraction } from '../lib/interactions';

function Dashboard() {
    const [jobs, setJobs] = useState([]);
    const [filteredJobs, setFilteredJobs] = useState([]);
    const [loading, setLoading] = useState(false);
    const [dashboardLoading, setDashboardLoading] = useState(false);
    const [scrapingLinkedIn, setScrapingLinkedIn] = useState(false);
    const [scrapingNaukri, setScrapingNaukri] = useState(false);
    const [scrapingFromSearch, setScrapingFromSearch] = useState(false);
    const [error, setError] = useState(null);
    const [success, setSuccess] = useState(null);
    const [searchTerm, setSearchTerm] = useState('');
    const [showFilters, setShowFilters] = useState(false);
    const [sortBy, setSortBy] = useState('date');
    const [sortOrder, setSortOrder] = useState('desc');
    const [filters, setFilters] = useState({ ...EMPTY_FILTERS });
    const [dashboardData, setDashboardData] = useState(null);
    const [dashboardError, setDashboardError] = useState(false);
    const [interactionState, setInteractionState] = useState({});
    const [totalJobs, setTotalJobs] = useState(null);
    const viewedJobIdsRef = useRef(new Set());

    useEffect(() => {
        fetchJobs();
        fetchDashboardData();
    }, []);

    useEffect(() => {
        applyFiltersAndSort();
    }, [filters, jobs, sortBy, sortOrder]);

    useEffect(() => {
        if (!success) return undefined;
        const timer = setTimeout(() => setSuccess(null), 5000);
        return () => clearTimeout(timer);
    }, [success]);

    const fetchJobs = async () => {
        setLoading(true);
        setError(null);

        try {
            const response = await axios.get('/api/jobs', {
                params: {
                    page: 1,
                    limit: 1000,
                    sortBy: 'scrapedAt',
                    sortOrder: 'desc',
                },
            });

            if (response.data.success && Array.isArray(response.data.data.jobs)) {
                setJobs(response.data.data.jobs);
                setTotalJobs(response.data.data.pagination?.total ?? null);
            } else {
                setError('Invalid jobs data received from the server.');
            }
        } catch (err) {
            setError('Failed to fetch jobs. Please try again later.');
            console.error('Error fetching jobs:', err);
        } finally {
            setLoading(false);
        }
    };

    const fetchDashboardData = async () => {
        setDashboardLoading(true);

        try {
            const response = await axios.get('/api/profile/dashboard');
            if (response.data.success) {
                setDashboardData(response.data.data);
                setDashboardError(false);
            }
        } catch (err) {
            setDashboardError(true);
            console.error('Error fetching dashboard data:', err);
        } finally {
            setDashboardLoading(false);
        }
    };

    const refreshDashboard = async () => {
        await Promise.all([fetchJobs(), fetchDashboardData()]);
    };

    const handleSearchSubmit = async event => {
        event?.preventDefault();

        if (!searchTerm.trim()) {
            setError('Please enter a search query');
            return;
        }

        try {
            setScrapingFromSearch(true);
            setError(null);
            setSuccess(null);

            const parts = searchTerm.trim().split(',').map(part => part.trim());
            const keyword = parts[0];
            const location = parts[1] || undefined;

            // Async run: start, then poll status until done/failed.
            let runId;
            try {
                const startResponse = await axios.post('/api/scrape/all', {
                    keyword,
                    location,
                    maxPages: 1,
                    async: true,
                });
                runId = startResponse.data.data?.runId;
            } catch (startError) {
                if (startError.response?.status === 409) {
                    runId = startError.response.data?.data?.runId;
                    setSuccess('A scrape is already running — waiting for it to finish.');
                } else {
                    throw startError;
                }
            }

            if (!runId) {
                setError('Scraping failed. Please try again.');
                return;
            }

            let runResults = null;
            for (let attempt = 0; attempt < 150; attempt += 1) {
                const statusResponse = await axios.get(`/api/scrape/status/${runId}`);
                const run = statusResponse.data.data;
                if (run.status === 'done' || run.status === 'failed') {
                    runResults = run.results;
                    break;
                }
                await new Promise(resolve => setTimeout(resolve, 2000));
            }

            if (runResults) {
                setFilters({ ...EMPTY_FILTERS });
                setShowFilters(false);

                await refreshDashboard();

                const linkedInCount = runResults.linkedin?.saved || 0;
                const naukriCount = runResults.naukri?.saved || 0;
                const totalCount = linkedInCount + naukriCount;

                setSuccess(
                    `Successfully scraped ${totalCount} jobs (LinkedIn: ${linkedInCount}, Naukri: ${naukriCount})`
                );
            } else {
                setError('Scraping failed. Please try again.');
            }
        } catch (err) {
            setError(
                `Failed to scrape jobs. ${err.response?.data?.message || err.message || ''}`
            );
            console.error('Scraping error:', err);
        } finally {
            setScrapingFromSearch(false);
        }
    };

    const triggerScrape = async source => {
        try {
            if (source === 'linkedin') {
                setScrapingLinkedIn(true);
            } else if (source === 'naukri') {
                setScrapingNaukri(true);
            }

            setError(null);
            setSuccess(null);

            const keyword = searchTerm || 'Software Engineer';
            const response = await axios.post(`/api/scrape/${source}`, {
                keyword,
                location: 'India',
            });

            if (response.data.success) {
                await refreshDashboard();
                setSuccess(
                    `Successfully scraped ${response.data.count || 0} jobs from ${source.charAt(0).toUpperCase() + source.slice(1)}.`
                );
            } else {
                setError('Scraping failed. Please try again.');
            }
        } catch (err) {
            setError(
                `Failed to scrape ${source} jobs. ${err.response?.data?.message || ''}`
            );
            console.error(err);
        } finally {
            if (source === 'linkedin') {
                setScrapingLinkedIn(false);
            } else if (source === 'naukri') {
                setScrapingNaukri(false);
            }
        }
    };

    const applyFiltersAndSort = () => {
        const filtered = applyJobFilters([...jobs], filters);

        filtered.sort((left, right) => {
            let compareLeft;
            let compareRight;

            switch (sortBy) {
                case 'title':
                    compareLeft = (left.title || '').toLowerCase();
                    compareRight = (right.title || '').toLowerCase();
                    break;
                case 'company':
                    compareLeft = (left.company || '').toLowerCase();
                    compareRight = (right.company || '').toLowerCase();
                    break;
                case 'location':
                    compareLeft = (left.location || '').toLowerCase();
                    compareRight = (right.location || '').toLowerCase();
                    break;
                case 'date':
                default:
                    compareLeft = parseTimePosted(left.timePosted || left.postedAt);
                    compareRight = parseTimePosted(right.timePosted || right.postedAt);
                    break;
            }

            if (compareLeft < compareRight) return sortOrder === 'asc' ? -1 : 1;
            if (compareLeft > compareRight) return sortOrder === 'asc' ? 1 : -1;
            return 0;
        });

        setFilteredJobs(filtered);
    };

    const clearAllFilters = () => {
        setFilters({ ...EMPTY_FILTERS });
        setShowFilters(false);
    };

    const hasActiveFilters = filtersActive(filters);

    const exportToCSV = () => {
        if (filteredJobs.length === 0) {
            setError('No jobs to export');
            return;
        }

        downloadCsv(
            `caliber-jobs-${new Date().toISOString().split('T')[0]}.csv`,
            ['Title', 'Company', 'Location', 'Salary', 'Source', 'URL'],
            filteredJobs.map(job => [
                job.title || 'N/A',
                job.company || 'N/A',
                job.location || 'N/A',
                formatSalary(job),
                job.source || 'Unknown',
                safeJobUrl(job.jobUrl),
            ]),
        );

        setSuccess(`Exported ${filteredJobs.length} jobs to CSV.`);
    };

    const syncJobState = (jobId, updates) => {
        setJobs(current =>
            current.map(job =>
                job._id === jobId ? { ...job, ...updates } : job
            )
        );

        setDashboardData(current =>
            {
                if (!current) return current;

                const nextSavedIds =
                    typeof updates.isSaved === 'boolean'
                        ? updates.isSaved
                            ? [...new Set([...(current.savedJobIds || []), jobId])]
                            : (current.savedJobIds || []).filter(id => id !== jobId)
                        : current.savedJobIds || [];

                const nextAppliedIds =
                    typeof updates.isApplied === 'boolean'
                        ? updates.isApplied
                            ? [...new Set([...(current.appliedJobIds || []), jobId])]
                            : (current.appliedJobIds || []).filter(id => id !== jobId)
                        : current.appliedJobIds || [];

                return {
                    ...current,
                    recommendations: (current.recommendations || []).map(item =>
                        item.job?._id === jobId
                            ? { ...item, job: { ...item.job, ...updates } }
                            : item
                    ),
                    savedJobIds: nextSavedIds,
                    appliedJobIds: nextAppliedIds,
                    metrics: {
                        ...current.metrics,
                        saved: nextSavedIds.length,
                        applied: nextAppliedIds.length,
                    },
                };
            }
        );
    };

    const setInteractionBusy = (jobId, value) => {
        setInteractionState(current => ({
            ...current,
            [jobId]: value,
        }));
    };

    const handleToggleSave = async job => {
        const nextActive = !job.isSaved;

        try {
            setInteractionBusy(job._id, true);
            await postInteraction(job._id, 'saved', nextActive);
            syncJobState(job._id, { isSaved: nextActive });
        } catch (err) {
            setError('Failed to update saved jobs.');
            console.error('Save interaction error:', err);
        } finally {
            setInteractionBusy(job._id, false);
        }
    };

    const handleView = async job => {
        if (!job?._id || viewedJobIdsRef.current.has(job._id)) return;
        viewedJobIdsRef.current.add(job._id);

        try {
            await postInteraction(job._id, 'viewed', true);
        } catch (err) {
            console.error('View interaction error:', err);
        }
    };

    const handleApply = async job => {
        if (job.isApplied) return;

        try {
            await postInteraction(job._id, 'applied', true);
            syncJobState(job._id, { isApplied: true });
        } catch (err) {
            console.error('Apply interaction error:', err);
        }
    };

    const isAnyScraping =
        scrapingLinkedIn || scrapingNaukri || scrapingFromSearch;

    const savedIdSet = new Set(dashboardData?.savedJobIds || []);
    const appliedIdSet = new Set(dashboardData?.appliedJobIds || []);

    return (
        <div className="min-h-screen flex flex-col">
            <Header
                onScrape={triggerScrape}
                scrapingLinkedIn={scrapingLinkedIn}
                scrapingNaukri={scrapingNaukri}
            />

            <main id="main-content" className="flex-1 max-w-[1200px] mx-auto px-4 py-8 w-full">
                <h1 className="sr-only">Dashboard</h1>
                {success && (
                    <div role="status" className="banner border-l-pine">
                        <CheckCircle size={20} aria-hidden="true" className="shrink-0 text-pine" />
                        <span className="flex-1">{success}</span>
                        <button
                            type="button"
                            aria-label="Dismiss"
                            onClick={() => setSuccess(null)}
                            className="p-2 -m-1 text-fade hover:text-ink"
                        >
                            <X size={18} aria-hidden="true" />
                        </button>
                    </div>
                )}

                {error && (
                    <div role="alert" className="banner border-l-danger">
                        <span className="flex-1">{error}</span>
                        <button
                            type="button"
                            aria-label="Dismiss"
                            onClick={() => setError(null)}
                            className="p-2 -m-1 text-fade hover:text-ink"
                        >
                            <X size={18} aria-hidden="true" />
                        </button>
                    </div>
                )}

                <div className="flex flex-col xl:flex-row flex-wrap gap-3 mb-4">
                    <form
                        onSubmit={handleSearchSubmit}
                        className="flex gap-2 flex-[2] min-w-[260px]"
                    >
                        <div className="flex-1 relative">
                            <Search
                                aria-hidden="true"
                                className="absolute left-3 top-1/2 -translate-y-1/2 text-fade pointer-events-none"
                                size={18}
                            />
                            <input
                                type="text"
                                aria-label="Search keywords, optionally comma-separated with a location"
                                placeholder="Search, or type 'frontend, Delhi' to fetch fresh jobs"
                                className="input-field pl-10"
                                value={searchTerm}
                                onChange={event => setSearchTerm(event.target.value)}
                                disabled={scrapingFromSearch}
                            />
                            {searchTerm && !scrapingFromSearch && (
                                <button
                                    type="button"
                                    aria-label="Clear search"
                                    onClick={() => setSearchTerm('')}
                                    className="absolute right-1 top-1/2 -translate-y-1/2 p-2 text-fade hover:text-ink transition-colors"
                                >
                                    <X size={16} aria-hidden="true" />
                                </button>
                            )}
                        </div>
                        <button
                            type="submit"
                            disabled={!searchTerm.trim() || scrapingFromSearch}
                            className="btn-primary whitespace-nowrap"
                        >
                            {scrapingFromSearch ? (
                                <>
                                    <Zap size={16} aria-hidden="true" className="animate-spin" />
                                    Fetching…
                                </>
                            ) : (
                                <>
                                    <Zap size={16} aria-hidden="true" />
                                    Fetch jobs
                                </>
                            )}
                        </button>
                    </form>

                    <div className="flex flex-wrap gap-2">
                        <label htmlFor="sort-select" className="sr-only">Sort jobs</label>
                        <select
                            id="sort-select"
                            value={`${sortBy}-${sortOrder}`}
                            onChange={event => {
                                const [field, order] = event.target.value.split('-');
                                setSortBy(field);
                                setSortOrder(order);
                            }}
                            className="input-field w-auto text-sm"
                        >
                            <option value="date-desc">Newest first</option>
                            <option value="date-asc">Oldest first</option>
                            <option value="title-asc">Title A–Z</option>
                            <option value="title-desc">Title Z–A</option>
                            <option value="company-asc">Company A–Z</option>
                            <option value="company-desc">Company Z–A</option>
                            <option value="location-asc">Location A–Z</option>
                            <option value="location-desc">Location Z–A</option>
                        </select>

                        <button
                            type="button"
                            onClick={() => setShowFilters(!showFilters)}
                            aria-expanded={showFilters}
                            className="btn-secondary lg:hidden"
                        >
                            <Filter size={16} aria-hidden="true" />
                            Filters
                        </button>

                        {hasActiveFilters && (
                            <button
                                type="button"
                                onClick={clearAllFilters}
                                className="btn-secondary"
                            >
                                <X size={16} aria-hidden="true" />
                                Reset
                            </button>
                        )}

                        <button
                            type="button"
                            onClick={exportToCSV}
                            disabled={filteredJobs.length === 0}
                            className="btn-secondary"
                        >
                            <Download size={16} aria-hidden="true" />
                            Export
                        </button>
                    </div>
                </div>

                <p className="text-sm text-fade mb-6 tabular-nums">
                    {dashboardData?.metrics?.jobsFound ?? jobs.length} jobs ·{' '}
                    {dashboardData?.metrics?.saved ?? 0} saved ·{' '}
                    {dashboardData?.metrics?.applied ?? 0} applied
                    {dashboardData?.hasProfile && (
                        <> · profile {dashboardData?.profile?.profileCompletion ?? 0}%</>
                    )}
                </p>

                <div className="lg:grid lg:grid-cols-[240px_minmax(0,1fr)] lg:gap-6 lg:items-start">
                    <aside className={showFilters ? 'block mb-6 lg:mb-0' : 'hidden lg:block'}>
                        <FilterPanel
                            filters={filters}
                            onFilterChange={setFilters}
                        />
                    </aside>

                    <div className="min-w-0">
                        <section aria-label="Personalized matches" className="sheet mb-6">
                            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 px-4 py-3 bg-paper border-b border-line">
                                <div>
                                    <h2 className="text-[17px] font-bold text-ink">
                                        Matches for your resume
                                        {dashboardData?.hasProfile && (
                                            <span className="text-fade font-semibold">
                                                {' '}({(dashboardData?.recommendations || []).length})
                                            </span>
                                        )}
                                    </h2>
                                    <p className="text-[13px] text-fade mt-0.5">
                                        Ranked against your profile from the current job feed.
                                    </p>
                                </div>
                                {!dashboardData?.hasProfile && !dashboardLoading && !dashboardError && (
                                    <Link to="/upload" className="btn-primary shrink-0">
                                        Upload resume
                                    </Link>
                                )}
                            </div>

                            {dashboardLoading && (
                                <div role="status" className="px-4 py-8 text-center text-fade">
                                    Loading your recommendations…
                                </div>
                            )}

                            {!dashboardLoading && dashboardError && !dashboardData && (
                                <div className="px-4 py-8 text-center">
                                    <p className="text-ink mb-1">Couldn’t load your matches.</p>
                                    <p className="text-sm text-fade mb-4">
                                        Your profile was not changed. Try again in a moment.
                                    </p>
                                    <button
                                        type="button"
                                        onClick={refreshDashboard}
                                        className="btn-secondary"
                                    >
                                        Retry
                                    </button>
                                </div>
                            )}

                            {!dashboardLoading && !dashboardError && !dashboardData?.hasProfile && (
                                <p className="px-4 py-8 text-center text-fade">
                                    Upload your resume and Caliber will rank these jobs against your skills.
                                </p>
                            )}

                            {!dashboardLoading &&
                                dashboardData?.hasProfile &&
                                (dashboardData?.recommendations || []).length === 0 && (
                                    <p className="px-4 py-8 text-center text-fade">
                                        Your profile is ready, but there are not enough matching jobs yet.
                                        Fetch a fresh batch and your matches will appear here.
                                    </p>
                                )}

                            {!dashboardLoading &&
                                (dashboardData?.recommendations || []).length > 0 && (
                                    <>
                                        <JobSheetHeader scored />
                                        {dashboardData.recommendations.map(item => (
                                            <JobCard
                                                key={item.job._id}
                                                job={item.job}
                                                recommendation={item}
                                                onSave={handleToggleSave}
                                                onApply={handleApply}
                                                onView={handleView}
                                                saving={Boolean(interactionState[item.job._id])}
                                            />
                                        ))}
                                    </>
                                )}
                        </section>

                        {isAnyScraping && (
                            <div role="status" className="banner border-l-pine">
                                <Zap aria-hidden="true" className="animate-spin text-pine shrink-0" size={20} />
                                <span>Fetching jobs from LinkedIn and Naukri. This may take a moment.</span>
                            </div>
                        )}

                        {loading && !isAnyScraping && (
                            <div role="status" className="text-center py-16">
                                <Zap aria-hidden="true" className="animate-spin mx-auto text-pine mb-4" size={40} />
                                <p className="text-ink text-lg font-medium">Loading jobs…</p>
                            </div>
                        )}

                        {!loading && !isAnyScraping && jobs.length === 0 && (
                            <div className="sheet text-center py-16 px-4">
                                <Briefcase aria-hidden="true" className="mx-auto text-fade mb-4" size={56} />
                                <h2 className="text-xl font-semibold text-ink mb-2">No jobs yet</h2>
                                <p className="text-fade mb-6">
                                    Get started by fetching jobs from LinkedIn or Naukri.
                                </p>
                                <div className="flex flex-wrap justify-center gap-3">
                                    <button
                                        type="button"
                                        onClick={() => triggerScrape('linkedin')}
                                        disabled={isAnyScraping}
                                        className="btn-primary"
                                    >
                                        <Zap size={16} aria-hidden="true" className={scrapingLinkedIn ? 'animate-spin' : ''} />
                                        {scrapingLinkedIn ? 'Fetching…' : 'LinkedIn'}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => triggerScrape('naukri')}
                                        disabled={isAnyScraping}
                                        className="btn-secondary"
                                    >
                                        <Zap size={16} aria-hidden="true" className={scrapingNaukri ? 'animate-spin' : ''} />
                                        {scrapingNaukri ? 'Fetching…' : 'Naukri'}
                                    </button>
                                </div>
                            </div>
                        )}

                        {!loading && !isAnyScraping && jobs.length > 0 && filteredJobs.length === 0 && (
                            <div className="sheet text-center py-16 px-4">
                                <Search aria-hidden="true" className="mx-auto text-fade mb-4" size={56} />
                                <h2 className="text-xl font-semibold text-ink mb-2">No matching jobs</h2>
                                <p className="text-fade mb-6">
                                    No jobs match the current filters.
                                </p>
                                <button
                                    type="button"
                                    onClick={clearAllFilters}
                                    className="btn-primary mx-auto"
                                >
                                    <X size={16} aria-hidden="true" />
                                    Clear all filters
                                </button>
                            </div>
                        )}

                        {!loading && !isAnyScraping && filteredJobs.length > 0 && (
                            <section aria-label="All jobs">
                                <p className="text-sm text-fade mb-3 tabular-nums">
                                    Showing {filteredJobs.length} of {totalJobs ?? jobs.length} jobs
                                </p>
                                <div className="sheet">
                                    <JobSheetHeader />
                                    {filteredJobs.map(job => (
                                        <JobCard
                                            key={job._id}
                                            job={{
                                                ...job,
                                                isSaved: job.isSaved ?? savedIdSet.has(job._id),
                                                isApplied: job.isApplied ?? appliedIdSet.has(job._id),
                                            }}
                                            onSave={handleToggleSave}
                                            onApply={handleApply}
                                            onView={handleView}
                                            saving={Boolean(interactionState[job._id])}
                                        />
                                    ))}
                                </div>
                            </section>
                        )}
                    </div>
                </div>
            </main>

            <footer className="border-t border-line py-6 mt-auto">
                <div className="max-w-[1200px] mx-auto px-4 text-center text-sm text-fade">
                    <p>&copy; {new Date().getFullYear()} Caliber. All rights reserved.</p>
                </div>
            </footer>
        </div>
    );
}

export default Dashboard;
