import { X } from 'lucide-react';
import { EMPTY_FILTERS, hasActiveFilters } from '../lib/filters';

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

const labelClass = 'block text-[13px] font-semibold text-ink mb-1.5';

const FIELDS = [
    {
        id: 'filter-source', field: 'source', label: 'Source', type: 'select',
        options: [['all', 'All sources'], ['linkedin', 'LinkedIn'], ['naukri', 'Naukri']],
    },
    { id: 'filter-company', field: 'company', label: 'Company', type: 'input', placeholder: 'e.g., Google, Microsoft' },
    { id: 'filter-location', field: 'location', label: 'Location', type: 'input', placeholder: 'e.g., Remote, Bengaluru' },
    {
        id: 'filter-role-family', field: 'roleFamily', label: 'Role family', type: 'select',
        options: [['', 'All role families'], ...ROLE_FAMILIES.map(f => [f, f])],
    },
    {
        id: 'filter-remote', field: 'remoteType', label: 'Remote', type: 'select',
        options: [['', 'Anywhere'], ['remote', 'Remote'], ['hybrid', 'Hybrid'], ['onsite', 'Onsite']],
    },
    {
        id: 'filter-employment', field: 'employmentType', label: 'Employment', type: 'select',
        options: [['', 'Any type'], ['full_time', 'Full time'], ['part_time', 'Part time'], ['internship', 'Internship'], ['contract', 'Contract']],
    },
    {
        id: 'filter-seniority', field: 'seniority', label: 'Seniority', type: 'select',
        options: [['', 'Any level'], ['internship', 'Internship'], ['entry', 'Entry'], ['junior', 'Junior'], ['mid', 'Mid'], ['senior', 'Senior']],
    },
    { id: 'filter-salary-min', field: 'salaryMin', label: 'Minimum salary (₹/year)', type: 'number', placeholder: 'e.g., 1200000' },
    { id: 'filter-salary-max', field: 'salaryMax', label: 'Maximum salary (₹/year)', type: 'number', placeholder: 'e.g., 3000000' },
];

export default function FilterPanel({ filters, onFilterChange }) {
    const handleChange = (field, value) => {
        onFilterChange({
            ...filters,
            [field]: value
        });
    };

    return (
        <div className="sheet p-4">
            <div className="space-y-4">
                {FIELDS.map(f => (
                    <div key={f.id}>
                        <label htmlFor={f.id} className={labelClass}>
                            {f.label}
                        </label>
                        {f.type === 'select' ? (
                            <select
                                id={f.id}
                                className="input-field"
                                value={filters[f.field] || (f.field === 'source' ? 'all' : '')}
                                onChange={(e) => handleChange(f.field, e.target.value)}
                            >
                                {f.options.map(([value, text]) => (
                                    <option key={value} value={value}>{text}</option>
                                ))}
                            </select>
                        ) : (
                            <input
                                id={f.id}
                                type={f.type}
                                {...(f.type === 'number' ? { min: '0', inputMode: 'numeric' } : {})}
                                placeholder={f.placeholder}
                                className="input-field"
                                value={filters[f.field] || ''}
                                onChange={(e) => handleChange(f.field, e.target.value)}
                            />
                        )}
                    </div>
                ))}
            </div>

            {hasActiveFilters(filters) && (
                <div className="mt-4 pt-4 border-t border-line">
                    <button
                        type="button"
                        onClick={() => onFilterChange({ ...EMPTY_FILTERS })}
                        className="btn-secondary px-3 py-1.5 text-[13px]"
                    >
                        <X size={14} aria-hidden="true" />
                        Reset all filters
                    </button>
                </div>
            )}
        </div>
    );
}
