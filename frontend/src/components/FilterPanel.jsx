import { X } from 'lucide-react';

const ROLE_FAMILIES = [
    'Backend',
    'Data',
    'DevOps / Cloud',
    'Frontend',
    'Full Stack',
    'Machine Learning / AI',
    'Mobile',
    'Software Engineering',
];

const selectClass =
    'w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-slate-100 focus:outline-none focus:ring-2 focus:ring-accent focus:border-transparent transition-all';
const inputClass =
    'w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-accent focus:border-transparent transition-all';
const labelClass = 'block text-sm font-semibold text-slate-300 mb-2';

export default function FilterPanel({ filters, onFilterChange }) {
    const handleChange = (field, value) => {
        onFilterChange({
            ...filters,
            [field]: value
        });
    };

    const hasActiveFilters = Boolean(
        filters.company ||
        filters.location ||
        (filters.source && filters.source !== 'all') ||
        filters.roleFamily ||
        filters.remoteType ||
        filters.employmentType ||
        filters.seniority ||
        filters.salaryMin ||
        filters.salaryMax
    );

    const clearAllFilters = () => {
        onFilterChange({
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
    };

    return (
        <div className="bg-slate-900 border border-slate-800 rounded-lg shadow-md p-5 mb-6 animate-slide-up">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {/* Source Filter */}
                <div>
                    <label htmlFor="filter-source" className={labelClass}>
                        Source
                    </label>
                    <select
                        id="filter-source"
                        className={selectClass}
                        value={filters.source || 'all'}
                        onChange={(e) => handleChange('source', e.target.value)}
                    >
                        <option value="all">All Sources</option>
                        <option value="linkedin">LinkedIn</option>
                        <option value="naukri">Naukri</option>
                    </select>
                </div>

                {/* Company Filter */}
                <div>
                    <label htmlFor="filter-company" className={labelClass}>
                        Company
                    </label>
                    <input
                        id="filter-company"
                        type="text"
                        placeholder="e.g., Google, Microsoft..."
                        className={inputClass}
                        value={filters.company || ''}
                        onChange={(e) => handleChange('company', e.target.value)}
                    />
                </div>

                {/* Location Filter */}
                <div>
                    <label htmlFor="filter-location" className={labelClass}>
                        Location
                    </label>
                    <input
                        id="filter-location"
                        type="text"
                        placeholder="e.g., Remote, Bangalore..."
                        className={inputClass}
                        value={filters.location || ''}
                        onChange={(e) => handleChange('location', e.target.value)}
                    />
                </div>

                {/* Role family Filter */}
                <div>
                    <label htmlFor="filter-role-family" className={labelClass}>
                        Role family
                    </label>
                    <select
                        id="filter-role-family"
                        className={selectClass}
                        value={filters.roleFamily || ''}
                        onChange={(e) => handleChange('roleFamily', e.target.value)}
                    >
                        <option value="">All role families</option>
                        {ROLE_FAMILIES.map(family => (
                            <option key={family} value={family}>{family}</option>
                        ))}
                    </select>
                </div>

                {/* Remote Filter */}
                <div>
                    <label htmlFor="filter-remote" className={labelClass}>
                        Remote
                    </label>
                    <select
                        id="filter-remote"
                        className={selectClass}
                        value={filters.remoteType || ''}
                        onChange={(e) => handleChange('remoteType', e.target.value)}
                    >
                        <option value="">Anywhere</option>
                        <option value="remote">Remote</option>
                        <option value="hybrid">Hybrid</option>
                        <option value="onsite">Onsite</option>
                    </select>
                </div>

                {/* Employment Filter */}
                <div>
                    <label htmlFor="filter-employment" className={labelClass}>
                        Employment
                    </label>
                    <select
                        id="filter-employment"
                        className={selectClass}
                        value={filters.employmentType || ''}
                        onChange={(e) => handleChange('employmentType', e.target.value)}
                    >
                        <option value="">Any type</option>
                        <option value="full_time">Full time</option>
                        <option value="part_time">Part time</option>
                        <option value="internship">Internship</option>
                        <option value="contract">Contract</option>
                    </select>
                </div>

                {/* Seniority Filter */}
                <div>
                    <label htmlFor="filter-seniority" className={labelClass}>
                        Seniority
                    </label>
                    <select
                        id="filter-seniority"
                        className={selectClass}
                        value={filters.seniority || ''}
                        onChange={(e) => handleChange('seniority', e.target.value)}
                    >
                        <option value="">Any level</option>
                        <option value="internship">Internship</option>
                        <option value="entry">Entry</option>
                        <option value="junior">Junior</option>
                        <option value="mid">Mid</option>
                        <option value="senior">Senior</option>
                    </select>
                </div>

                {/* Salary minimum Filter */}
                <div>
                    <label htmlFor="filter-salary-min" className={labelClass}>
                        Minimum salary (₹/year)
                    </label>
                    <input
                        id="filter-salary-min"
                        type="number"
                        min="0"
                        inputMode="numeric"
                        placeholder="e.g., 1200000"
                        className={inputClass}
                        value={filters.salaryMin || ''}
                        onChange={(e) => handleChange('salaryMin', e.target.value)}
                    />
                </div>

                {/* Salary maximum Filter */}
                <div>
                    <label htmlFor="filter-salary-max" className={labelClass}>
                        Maximum salary (₹/year)
                    </label>
                    <input
                        id="filter-salary-max"
                        type="number"
                        min="0"
                        inputMode="numeric"
                        placeholder="e.g., 3000000"
                        className={inputClass}
                        value={filters.salaryMax || ''}
                        onChange={(e) => handleChange('salaryMax', e.target.value)}
                    />
                </div>
            </div>

            {/* Clear All Filters Button */}
            {hasActiveFilters && (
                <div className="mt-4 pt-4 border-t border-slate-800">
                    <button
                        onClick={clearAllFilters}
                        className="px-4 py-2 bg-slate-800 border border-slate-700 text-slate-300 rounded-lg hover:bg-slate-700 transition-colors flex items-center gap-2 text-sm"
                    >
                        <X size={16} />
                        Reset All Filters
                    </button>
                </div>
            )}
        </div>
    );
}
