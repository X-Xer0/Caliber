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
import JobCard from '../components/JobCard';
import FilterPanel from '../components/FilterPanel';
import { buildCsv } from '../lib/csv';
import { formatSalary } from '../lib/format';
import { safeJobUrl } from '../lib/jobUrl';
import { parseTimePosted } from '../lib/timePosted';
import '../App.css';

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
    const [filters, setFilters] = useState({
        company: '',
        location: '',
        source: 'all',
        roleFamily: '',
        remoteType: '',
        employmentType: '',
        seniority: '',
        salaryMin: '',
        salaryMax: '',
    });
    const [dashboardData, setDashboardData] = useState(null);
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
            }
        } catch (err) {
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
                setFilters({
                    company: '',
                    location: '',
                    source: 'all',
                    roleFamily: '',
                    remoteType: '',
                    employmentType: '',
                    seniority: '',
                    salaryMin: '',
                    salaryMax: '',
                });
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
        let filtered = [...jobs];

        if (filters.company) {
            const needle = filters.company.toLowerCase();
            filtered = filtered.filter(job =>
                (job.company || '').toLowerCase().includes(needle)
            );
        }

        if (filters.location) {
            const needle = filters.location.toLowerCase();
            filtered = filtered.filter(job =>
                (job.location || '').toLowerCase().includes(needle)
            );
        }

        if (filters.source && filters.source !== 'all') {
            filtered = filtered.filter(
                job => job.source?.toLowerCase() === filters.source.toLowerCase()
            );
        }

        if (filters.roleFamily) {
            filtered = filtered.filter(job => job.roleFamily === filters.roleFamily);
        }

        if (filters.remoteType) {
            filtered = filtered.filter(job => job.remoteType === filters.remoteType);
        }

        if (filters.employmentType) {
            filtered = filtered.filter(job => job.employmentType === filters.employmentType);
        }

        if (filters.seniority) {
            filtered = filtered.filter(job => job.seniority === filters.seniority);
        }

        const salaryMinValue = Number(filters.salaryMin);
        if (filters.salaryMin && Number.isFinite(salaryMinValue)) {
            filtered = filtered.filter(
                job => typeof job.salaryMax === 'number' && job.salaryMax >= salaryMinValue
            );
        }

        const salaryMaxValue = Number(filters.salaryMax);
        if (filters.salaryMax && Number.isFinite(salaryMaxValue)) {
            filtered = filtered.filter(
                job => typeof job.salaryMin === 'number' && job.salaryMin <= salaryMaxValue
            );
        }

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
        setFilters({
            company: '',
            location: '',
            source: 'all',
        });
        setShowFilters(false);
    };

    const hasActiveFilters =
        filters.company || filters.location || filters.source !== 'all';

    const exportToCSV = () => {
        if (filteredJobs.length === 0) {
            setError('No jobs to export');
            return;
        }

        const headers = ['Title', 'Company', 'Location', 'Salary', 'Source', 'URL'];
        const csvContent = buildCsv(
            headers,
            filteredJobs.map(job => [
                job.title || 'N/A',
                job.company || 'N/A',
                job.location || 'N/A',
                formatSalary(job),
                job.source || 'Unknown',
                safeJobUrl(job.jobUrl),
            ]),
        );

        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = window.URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = `caliber-jobs-${new Date().toISOString().split('T')[0]}.csv`;
        document.body.appendChild(anchor);
        anchor.click();
        document.body.removeChild(anchor);
        window.URL.revokeObjectURL(url);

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
            await axios.post('/api/profile/interactions', {
                jobId: job._id,
                type: 'saved',
                active: nextActive,
            });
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
            await axios.post('/api/profile/interactions', {
                jobId: job._id,
                type: 'viewed',
                active: true,
            });
        } catch (err) {
            console.error('View interaction error:', err);
        }
    };

    const handleApply = async job => {
        if (job.isApplied) return;

        try {
            await axios.post('/api/profile/interactions', {
                jobId: job._id,
                type: 'applied',
                active: true,
            });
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
        <div className="min-h-screen bg-slate-950 flex flex-col">
            <Header
                onScrape={triggerScrape}
                scrapingLinkedIn={scrapingLinkedIn}
                scrapingNaukri={scrapingNaukri}
            />

            <main className="flex-1 max-w-7xl mx-auto px-4 py-8 w-full">
                {success && (
                    <div className="mb-6 p-4 bg-slate-900 border border-slate-800 text-slate-100 rounded-lg animate-fade-in flex items-center gap-3">
                        <CheckCircle size={20} className="flex-shrink-0 text-accent" />
                        <span>{success}</span>
                        <button
                            type="button"
                            aria-label="Dismiss"
                            onClick={() => setSuccess(null)}
                            className="ml-auto text-slate-400 hover:text-slate-100"
                        >
                            <X size={18} />
                        </button>
                    </div>
                )}

                {error && (
                    <div className="mb-6 p-4 bg-slate-900 border border-slate-800 text-rose-500 rounded-lg animate-fade-in flex items-center gap-3">
                        <span className="flex-1">{error}</span>
                        <button
                            type="button"
                            aria-label="Dismiss"
                            onClick={() => setError(null)}
                            className="text-slate-400 hover:text-slate-100"
                        >
                            <X size={18} />
                        </button>
                    </div>
                )}

                <div className="mb-8">
                    <div className="flex flex-col sm:flex-row gap-4 mb-6">
                        <form
                            onSubmit={handleSearchSubmit}
                            className="flex gap-2 flex-[2]"
                        >
                            <div className="flex-1 relative">
                                <Search
                                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                                    size={18}
                                />
                                <input
                                    type="text"
                                    placeholder="Search and scrape: 'frontend' or 'frontend, delhi'"
                                    className="w-full px-4 pl-10 py-2.5 bg-slate-900 border border-slate-700 rounded-lg text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-accent focus:border-transparent transition-all"
                                    value={searchTerm}
                                    onChange={event => setSearchTerm(event.target.value)}
                                    disabled={scrapingFromSearch}
                                />
                                {searchTerm && !scrapingFromSearch && (
                                    <button
                                        type="button"
                                        aria-label="Clear search"
                                        onClick={() => setSearchTerm('')}
                                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-100 transition-colors"
                                    >
                                        <X size={16} />
                                    </button>
                                )}
                            </div>
                            <button
                                type="submit"
                                disabled={!searchTerm.trim() || scrapingFromSearch}
                                className="px-4 py-2.5 bg-accent hover:bg-accent/90 disabled:bg-slate-700 disabled:cursor-not-allowed text-white font-medium rounded-lg transition-all flex items-center gap-2 whitespace-nowrap text-sm"
                            >
                                {scrapingFromSearch ? (
                                    <>
                                        <Zap size={16} className="animate-spin" />
                                        Scraping...
                                    </>
                                ) : (
                                    <>
                                        <Zap size={16} />
                                        Search
                                    </>
                                )}
                            </button>
                        </form>

                        <select
                            value={`${sortBy}-${sortOrder}`}
                            onChange={event => {
                                const [field, order] = event.target.value.split('-');
                                setSortBy(field);
                                setSortOrder(order);
                            }}
                            className="px-4 py-2.5 bg-slate-900 border border-slate-700 rounded-lg text-slate-100 focus:outline-none focus:ring-2 focus:ring-accent focus:border-transparent transition-all text-sm min-w-[160px]"
                        >
                            <option value="date-desc">Newest First</option>
                            <option value="date-asc">Oldest First</option>
                            <option value="title-asc">Title A-Z</option>
                            <option value="title-desc">Title Z-A</option>
                            <option value="company-asc">Company A-Z</option>
                            <option value="company-desc">Company Z-A</option>
                            <option value="location-asc">Location A-Z</option>
                            <option value="location-desc">Location Z-A</option>
                        </select>

                        <button
                            onClick={() => setShowFilters(!showFilters)}
                            className={`px-4 py-2.5 font-medium rounded-lg transition-all flex items-center gap-2 text-sm ${showFilters
                                ? 'bg-accent text-white'
                                : 'bg-slate-900 border border-slate-700 text-slate-300 hover:bg-slate-800'
                                }`}
                        >
                            <Filter size={16} />
                            Filters
                        </button>

                        {hasActiveFilters && (
                            <button
                                onClick={clearAllFilters}
                                className="px-4 py-2.5 bg-slate-900 border border-slate-700 text-slate-300 rounded-lg hover:bg-slate-800 transition-colors flex items-center gap-2 text-sm"
                            >
                                <X size={16} />
                                Reset
                            </button>
                        )}

                        <button
                            onClick={exportToCSV}
                            disabled={filteredJobs.length === 0}
                            className="px-4 py-2.5 bg-slate-900 border border-slate-700 text-slate-300 rounded-lg hover:bg-slate-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center gap-2 text-sm"
                        >
                            <Download size={16} />
                            Export
                        </button>
                    </div>

                    {showFilters && (
                        <FilterPanel
                            filters={filters}
                            onFilterChange={setFilters}
                        />
                    )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 mb-8">
                    <div className="bg-slate-900 border border-slate-800 rounded-lg shadow-md p-4 text-center">
                        <div className="text-3xl font-bold text-accent">
                            {dashboardData?.metrics?.jobsFound ?? jobs.length}
                        </div>
                        <div className="text-slate-400 mt-1 text-sm">Active Jobs</div>
                    </div>
                    <div className="bg-slate-900 border border-slate-800 rounded-lg shadow-md p-4 text-center">
                        <div className="text-3xl font-bold text-accent">
                            {dashboardData?.metrics?.saved ?? 0}
                        </div>
                        <div className="text-slate-400 mt-1 text-sm">Saved Jobs</div>
                    </div>
                    <div className="bg-slate-900 border border-slate-800 rounded-lg shadow-md p-4 text-center">
                        <div className="text-3xl font-bold text-accent">
                            {dashboardData?.metrics?.applied ?? 0}
                        </div>
                        <div className="text-slate-400 mt-1 text-sm">Applied</div>
                    </div>
                    <div className="bg-slate-900 border border-slate-800 rounded-lg shadow-md p-4 text-center">
                        <div className="text-3xl font-bold text-accent">
                            {dashboardData?.profile?.profileCompletion ?? 0}%
                        </div>
                        <div className="text-slate-400 mt-1 text-sm">Profile Strength</div>
                    </div>
                </div>

                <section className="mb-10 bg-slate-900 border border-slate-800 rounded-lg shadow-md p-6">
                    <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-5">
                        <div>
                            <h2 className="text-xl font-semibold text-slate-100">
                                Personalized Matches
                            </h2>
                            <p className="text-sm text-slate-400 mt-1">
                                Resume-driven recommendations from the intelligence engine.
                            </p>
                        </div>
                        {dashboardData?.hasProfile ? (
                            <div className="text-sm text-slate-400">
                                {(dashboardData?.recommendations || []).length} recommendation
                                {(dashboardData?.recommendations || []).length === 1 ? '' : 's'}
                            </div>
                        ) : (
                            <Link
                                to="/upload"
                                className="inline-flex items-center justify-center px-4 py-2 bg-accent text-white rounded-lg hover:bg-accent/90 transition-colors text-sm font-medium"
                            >
                                Upload Resume
                            </Link>
                        )}
                    </div>

                    {dashboardLoading && (
                        <div className="text-center py-8 text-slate-400">
                            Loading your recommendations...
                        </div>
                    )}

                    {!dashboardLoading && !dashboardData?.hasProfile && (
                        <div className="border border-dashed border-slate-700 rounded-lg p-8 text-center">
                            <Briefcase className="mx-auto text-slate-600 mb-4" size={40} />
                            <p className="text-slate-300 mb-2">
                                Upload your resume to unlock personalized matches.
                            </p>
                            <p className="text-sm text-slate-500">
                                We’ll extract your skills, infer likely roles, and rank the latest jobs against your profile.
                            </p>
                        </div>
                    )}

                    {!dashboardLoading &&
                        dashboardData?.hasProfile &&
                        (dashboardData?.recommendations || []).length === 0 && (
                            <div className="border border-dashed border-slate-700 rounded-lg p-8 text-center">
                                <p className="text-slate-300 mb-2">
                                    Your profile is ready, but we need more jobs to rank.
                                </p>
                                <p className="text-sm text-slate-500">
                                    Scrape a fresh batch from LinkedIn or Naukri and your feed will update here.
                                </p>
                            </div>
                        )}

                    {!dashboardLoading &&
                        (dashboardData?.recommendations || []).length > 0 && (
                            <div className="grid grid-cols-1 gap-4">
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
                            </div>
                        )}
                </section>

                {isAnyScraping && (
                    <div className="mb-6 p-6 bg-slate-900 border border-slate-800 rounded-lg animate-fade-in">
                        <div className="flex items-center justify-center gap-3">
                            <Zap className="animate-spin text-accent" size={24} />
                            <span className="text-slate-300 font-medium">
                                Fetching jobs from LinkedIn and Naukri. This may take a moment.
                            </span>
                        </div>
                    </div>
                )}

                {loading && !isAnyScraping && (
                    <div className="text-center py-16">
                        <Zap className="animate-spin mx-auto text-accent mb-4" size={48} />
                        <p className="text-slate-100 text-lg font-medium">Loading jobs...</p>
                    </div>
                )}

                {!loading && !isAnyScraping && jobs.length === 0 && (
                    <div className="text-center py-16 bg-slate-900 border border-slate-800 rounded-lg shadow-md">
                        <Briefcase className="mx-auto text-slate-700 mb-4" size={64} />
                        <h3 className="text-xl font-semibold text-slate-100 mb-2">No Jobs Found</h3>
                        <p className="text-slate-400 mb-6">
                            Get started by scraping jobs from LinkedIn or Naukri.
                        </p>
                        <div className="flex justify-center gap-4">
                            <button
                                onClick={() => triggerScrape('linkedin')}
                                disabled={isAnyScraping}
                                className="auth-button flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                <Zap size={18} className={scrapingLinkedIn ? 'animate-spin' : ''} />
                                {scrapingLinkedIn ? 'Scraping...' : 'Scrape LinkedIn'}
                            </button>
                            <button
                                onClick={() => triggerScrape('naukri')}
                                disabled={isAnyScraping}
                                className="auth-button flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                <Zap size={18} className={scrapingNaukri ? 'animate-spin' : ''} />
                                {scrapingNaukri ? 'Scraping...' : 'Scrape Naukri'}
                            </button>
                        </div>
                    </div>
                )}

                {!loading && !isAnyScraping && jobs.length > 0 && filteredJobs.length === 0 && (
                    <div className="text-center py-16 bg-slate-900 border border-slate-800 rounded-lg shadow-md">
                        <Search className="mx-auto text-slate-700 mb-4" size={64} />
                        <h3 className="text-xl font-semibold text-slate-100 mb-2">No Matching Jobs</h3>
                        <p className="text-slate-400 mb-4">
                            We couldn&apos;t find any jobs matching your filters.
                        </p>
                        <button
                            onClick={clearAllFilters}
                            className="auth-button flex items-center gap-2 mx-auto"
                        >
                            <X size={18} />
                            Clear All Filters
                        </button>
                    </div>
                )}

                {!loading && !isAnyScraping && filteredJobs.length > 0 && (
                    <>
                        <div className="mb-4 flex items-center justify-between gap-4">
                            <div className="text-sm text-slate-400">
                                Showing {filteredJobs.length} of {totalJobs ?? jobs.length} jobs
                            </div>
                            <div className="text-sm text-slate-500">
                                Sort: {sortBy} ({sortOrder})
                            </div>
                        </div>
                        <div className="grid grid-cols-1 gap-4 animate-slide-up">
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
                    </>
                )}
            </main>

            <footer className="bg-slate-900 border-t border-slate-800 py-6 mt-auto">
                <div className="max-w-7xl mx-auto px-4 text-center text-slate-400">
                    <p>&copy; 2026 Caliber. All rights reserved.</p>
                </div>
            </footer>
        </div>
    );
}

export default Dashboard;
