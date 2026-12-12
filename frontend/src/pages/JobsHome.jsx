import { useRef, useState, useEffect } from 'react';
import { Search, Briefcase, Zap, Filter, Download } from 'lucide-react';
import axios from 'axios';
import Header from '../components/Header';
import JobCard from '../components/JobCard';
import FilterPanel from '../components/FilterPanel';
import { buildCsv } from '../lib/csv';
import { formatSalary } from '../lib/format';
import { safeJobUrl } from '../lib/jobUrl';
import '../App.css';

function JobsHome() {
    const [jobs, setJobs] = useState([]);
    const [filteredJobs, setFilteredJobs] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const [searchTerm, setSearchTerm] = useState('');
    const [showFilters, setShowFilters] = useState(false);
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
    const [interactionState, setInteractionState] = useState({});
    const viewedJobIdsRef = useRef(new Set());

    // Fetch jobs on mount
    useEffect(() => {
        fetchJobs();
    }, []);

    // Filter jobs when search term or filters change
    useEffect(() => {
        applyFilters();
    }, [searchTerm, filters, jobs]);

    const fetchJobs = async () => {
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
            });

            const payload = response.data?.data;

            if (response.data.success && Array.isArray(payload?.jobs)) {
                setJobs(payload.jobs);
            } else {
                setError('Invalid data structure received.');
            }
        } catch (err) {
            setError('Failed to fetch jobs. Please try again later.');
            console.error('Error fetching jobs:', err);
        } finally {
            setLoading(false);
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

    const applyFilters = () => {
        let filtered = jobs;

        // Search filter
        if (searchTerm) {
            filtered = filtered.filter(
                job =>
                    job.title?.toLowerCase().includes(searchTerm.toLowerCase()) ||
                    job.company?.toLowerCase().includes(searchTerm.toLowerCase())
            );
        }

        // Company filter
        if (filters.company) {
            filtered = filtered.filter(job =>
                job.company?.toLowerCase().includes(filters.company.toLowerCase())
            );
        }

        // Location filter
        if (filters.location) {
            filtered = filtered.filter(job =>
                job.location?.toLowerCase().includes(filters.location.toLowerCase())
            );
        }

        // Source filter
        if (filters.source && filters.source !== 'all') {
            filtered = filtered.filter(job => job.source === filters.source);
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

        setFilteredJobs(filtered);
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
            await axios.post('/api/profile/interactions', {
                jobId: job._id,
                type: 'saved',
                active: nextActive,
            });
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
            await axios.post('/api/profile/interactions', {
                jobId: job._id,
                type: 'applied',
                active: true,
            });
            syncJob(job._id, { isApplied: true });
        } catch (err) {
            console.error('Apply interaction error:', err);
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

    const handleFilterChange = newFilters => {
        setFilters(newFilters);
    };

    const exportToCSV = () => {
        if (filteredJobs.length === 0) {
            alert('No jobs to export');
            return;
        }

        const headers = ['Title', 'Company', 'Location', 'Salary', 'Source', 'URL'];
        const csvContent = buildCsv(
            headers,
            filteredJobs.map(job => [
                job.title || '',
                job.company || '',
                job.location || '',
                formatSalary(job),
                job.source || '',
                safeJobUrl(job.jobUrl),
            ]),
        );

        const blob = new Blob([csvContent], { type: 'text/csv' });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `jobs-${new Date().toISOString().split('T')[0]}.csv`;
        a.click();
    };

    return (
        <div className="min-h-screen bg-slate-950 text-slate-100">
            <Header onScrape={triggerScrape} />

            {/* Main Content */}
            <main className="max-w-7xl mx-auto px-4 py-8">
                {/* Error Alert */}
                {error && (
                    <div className="mb-6 p-4 bg-red-950 border border-red-800 text-red-200 rounded-lg animate-fade-in">
                        {error}
                    </div>
                )}

                {/* Search and Actions */}
                <div className="mb-8">
                    <div className="flex flex-col sm:flex-row gap-4 mb-6">
                        <div className="flex-1 relative">
                            <Search
                                className="absolute left-3 top-3 text-slate-400"
                                size={20}
                            />
                            <input
                                type="text"
                                placeholder="Search jobs by title or company..."
                                className="input-field pl-10"
                                value={searchTerm}
                                onChange={e => setSearchTerm(e.target.value)}
                            />
                        </div>
                        <button
                            onClick={() => setShowFilters(!showFilters)}
                            className="btn-primary flex items-center gap-2"
                        >
                            <Filter size={18} />
                            Filters
                        </button>
                        <button
                            onClick={exportToCSV}
                            className="btn-primary flex items-center gap-2"
                        >
                            <Download size={18} />
                            Export
                        </button>
                    </div>

                    {/* Filter Panel */}
                    {showFilters && (
                        <FilterPanel
                            filters={filters}
                            onFilterChange={handleFilterChange}
                        />
                    )}
                </div>

                {/* Stats */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
                    <div className="card text-center">
                        <div className="text-3xl font-bold text-accent">
                            {filteredJobs.length}
                        </div>
                        <div className="text-slate-400 mt-1">Jobs Found</div>
                    </div>
                    <div className="card text-center">
                        <div className="text-3xl font-bold text-accent">
                            {new Set(jobs.map(j => j.source)).size}
                        </div>
                        <div className="text-slate-400 mt-1">Sources</div>
                    </div>
                    <div className="card text-center">
                        <div className="text-3xl font-bold text-emerald-400">
                            {new Set(jobs.map(j => j.company)).size}
                        </div>
                        <div className="text-slate-400 mt-1">Companies</div>
                    </div>
                </div>

                {/* Loading State */}
                {loading && (
                    <div className="text-center py-12">
                        <Zap className="animate-spin mx-auto text-accent" size={32} />
                        <p className="text-slate-400 mt-4">Loading jobs...</p>
                    </div>
                )}

                {/* Jobs Grid */}
                {!loading && filteredJobs.length === 0 && (
                    <div className="text-center py-12">
                        <Briefcase className="mx-auto text-slate-400 mb-4" size={48} />
                        <p className="text-slate-500 text-lg">
                            {jobs.length === 0
                                ? 'No jobs scraped yet. Click "Scrape" to get started!'
                                : 'No jobs match your filters.'}
                        </p>
                    </div>
                )}

                {!loading && filteredJobs.length > 0 && (
                    <div className="grid grid-cols-1 gap-4 animate-slide-up">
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
            </main>

            {/* Footer */}
            <footer className="bg-slate-900 border-t border-slate-800 py-6 mt-12">
                <div className="max-w-7xl mx-auto px-4 text-center text-slate-400">
                    <p>&copy; 2024 Caliber Job Scraper. All rights reserved.</p>
                </div>
            </footer>
        </div>
    );
}

export default JobsHome;
