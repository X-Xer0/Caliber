import { useRef, useState, useEffect } from 'react';
import { Search, Briefcase, Zap, Filter, Download } from 'lucide-react';
import axios from 'axios';
import Header from '../components/Header';
import JobCard, { JobSheetHeader } from '../components/JobCard';
import FilterPanel from '../components/FilterPanel';
import { downloadCsv } from '../lib/csv';
import { formatSalary } from '../lib/format';
import { safeJobUrl } from '../lib/jobUrl';
import { EMPTY_FILTERS, applyJobFilters } from '../lib/filters';
import { postInteraction } from '../lib/interactions';

function JobsHome() {
    const [jobs, setJobs] = useState([]);
    const [filteredJobs, setFilteredJobs] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const [searchTerm, setSearchTerm] = useState('');
    const [showFilters, setShowFilters] = useState(false);
    const [filters, setFilters] = useState({ ...EMPTY_FILTERS });
    const [interactionState, setInteractionState] = useState({});
    const viewedJobIdsRef = useRef(new Set());

    // Server refetch (debounced, abortable) whenever the search or
    // filters change; the client filter below stays as instant preview
    // over the returned page.
    useEffect(() => {
        const controller = new AbortController();
        const timer = setTimeout(() => fetchJobs(controller.signal), 300);
        return () => {
            clearTimeout(timer);
            controller.abort();
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [searchTerm, filters]);

    // Filter jobs when search term or filters change
    useEffect(() => {
        setFilteredJobs(applyJobFilters(jobs, filters, searchTerm));
    }, [searchTerm, filters, jobs]);

    const fetchJobs = async (signal) => {
        setLoading(true);
        setError(null);

        try {
            const response = await axios.get('/api/jobs', {
                params: {
                    page: 1,
                    limit: 60,
                    search: searchTerm,
                    source: filters.source,
                    company: filters.company,
                    roleFamily: filters.roleFamily || undefined,
                    remoteType: filters.remoteType || undefined,
                    employmentType: filters.employmentType || undefined,
                    seniority: filters.seniority || undefined,
                    salaryMin: filters.salaryMin || undefined,
                    salaryMax: filters.salaryMax || undefined,
                    sortBy: 'scrapedAt',
                    sortOrder: 'desc',
                },
                signal,
            });

            const payload = response.data?.data;

            if (signal?.aborted) return;
            if (response.data.success && Array.isArray(payload?.jobs)) {
                setJobs(payload.jobs);
            } else {
                setError('Invalid data structure received.');
            }
        } catch (err) {
            if (signal?.aborted || axios.isCancel(err)) return;
            setError('Failed to fetch jobs. Please try again later.');
            console.error('Error fetching jobs:', err);
        } finally {
            if (!signal?.aborted) setLoading(false);
        }
    };

    const triggerScrape = async source => {
        try {
            setLoading(true);
            setError(null);

            // default fallback values
            const keyword = searchTerm || 'Software Engineer';
            const location = filters.location || 'Remote';

            let response;

            if (source === 'linkedin') {
                response = await axios.post(`/api/scrape/linkedin`, {
                    keyword,
                    location,
                });
            } else if (source === 'naukri') {
                response = await axios.post(`/api/scrape/naukri`, {
                    keyword,
                    location,
                });
            }

            if (response.data.success) {
                fetchJobs();
            } else {
                setError('Scraping failed — server did not return success.');
            }
        } catch (err) {
            setError(`Failed to scrape ${source} jobs.`);
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    const syncJob = (jobId, updates) => {
        setJobs(current =>
            current.map(job => (job._id === jobId ? { ...job, ...updates } : job))
        );
    };

    const handleToggleSave = async job => {
        const nextActive = !job.isSaved;
        setInteractionState(state => ({ ...state, [job._id]: true }));
        try {
            await postInteraction(job._id, 'saved', nextActive);
            syncJob(job._id, { isSaved: nextActive });
        } catch (err) {
            console.error('Save interaction error:', err);
        } finally {
            setInteractionState(state => ({ ...state, [job._id]: false }));
        }
    };

    const handleApply = async job => {
        if (job.isApplied) return;
        try {
            await postInteraction(job._id, 'applied', true);
            syncJob(job._id, { isApplied: true });
        } catch (err) {
            console.error('Apply interaction error:', err);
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

    const exportToCSV = () => {
        if (filteredJobs.length === 0) {
            setError('No jobs to export');
            return;
        }

        downloadCsv(
            `jobs-${new Date().toISOString().split('T')[0]}.csv`,
            ['Title', 'Company', 'Location', 'Salary', 'Source', 'URL'],
            filteredJobs.map(job => [
                job.title || '',
                job.company || '',
                job.location || '',
                formatSalary(job),
                job.source || '',
                safeJobUrl(job.jobUrl),
            ]),
        );
    };

    return (
        <div className="min-h-screen">
            <Header onScrape={triggerScrape} />

            <main id="main-content" className="max-w-[1200px] mx-auto px-4 py-8">
                <h1 className="text-[28px] leading-8 font-bold text-ink">Jobs</h1>
                <p className="text-sm text-fade mt-1 mb-6 tabular-nums">
                    {filteredJobs.length} jobs · {new Set(jobs.map(j => j.source)).size} sources ·{' '}
                    {new Set(jobs.map(j => j.company)).size} companies
                </p>

                {error && (
                    <div role="alert" className="banner border-l-danger">
                        <span className="flex-1">{error}</span>
                    </div>
                )}

                <div className="flex flex-col sm:flex-row gap-3 mb-6">
                    <div className="flex-1 relative">
                        <Search
                            aria-hidden="true"
                            className="absolute left-3 top-1/2 -translate-y-1/2 text-fade"
                            size={18}
                        />
                        <input
                            type="text"
                            aria-label="Search jobs by title or company"
                            placeholder="Search by title or company…"
                            className="input-field pl-10"
                            value={searchTerm}
                            onChange={e => setSearchTerm(e.target.value)}
                        />
                    </div>
                    <button
                        type="button"
                        onClick={() => setShowFilters(!showFilters)}
                        aria-expanded={showFilters}
                        className="btn-secondary lg:hidden"
                    >
                        <Filter size={16} aria-hidden="true" />
                        Filters
                    </button>
                    <button type="button" onClick={exportToCSV} className="btn-secondary">
                        <Download size={16} aria-hidden="true" />
                        Export
                    </button>
                </div>

                <div className="lg:grid lg:grid-cols-[240px_minmax(0,1fr)] lg:gap-6 lg:items-start">
                    <aside className={showFilters ? 'block mb-6 lg:mb-0' : 'hidden lg:block'}>
                        <FilterPanel filters={filters} onFilterChange={setFilters} />
                    </aside>

                    <section aria-label="Job listings">
                        {loading && (
                            <div role="status" className="text-center py-12">
                                <Zap aria-hidden="true" className="animate-spin mx-auto text-pine" size={32} />
                                <p className="text-fade mt-4">Loading jobs…</p>
                            </div>
                        )}

                        {!loading && filteredJobs.length === 0 && (
                            <div className="sheet text-center py-12 px-4">
                                <Briefcase aria-hidden="true" className="mx-auto text-fade mb-4" size={48} />
                                <p className="text-fade text-lg">
                                    {jobs.length === 0
                                        ? 'No jobs scraped yet. Use LinkedIn or Naukri above to get started.'
                                        : 'No jobs match your filters.'}
                                </p>
                            </div>
                        )}

                        {!loading && filteredJobs.length > 0 && (
                            <div className="sheet">
                                <JobSheetHeader />
                                {filteredJobs.map(job => (
                                    <JobCard
                                        key={job._id || job.id}
                                        job={job}
                                        onSave={handleToggleSave}
                                        onApply={handleApply}
                                        onView={handleView}
                                        saving={Boolean(interactionState[job._id])}
                                    />
                                ))}
                            </div>
                        )}
                    </section>
                </div>
            </main>

            <footer className="border-t border-line py-6 mt-12">
                <div className="max-w-[1200px] mx-auto px-4 text-center text-sm text-fade">
                    <p>&copy; {new Date().getFullYear()} Caliber. All rights reserved.</p>
                </div>
            </footer>
        </div>
    );
}

export default JobsHome;
