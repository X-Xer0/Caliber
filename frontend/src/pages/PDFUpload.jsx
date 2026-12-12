import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import {
  Upload,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  Brain,
} from 'lucide-react';
import JobCard from '../components/JobCard';

export default function PDFUploader() {
  const [file, setFile] = useState(null);
  const [status, setStatus] = useState({ type: 'idle', message: '' });
  const [result, setResult] = useState(null);
  const viewedJobIdsRef = useRef(new Set());

  const onFileChange = event => {
    const selected = event.target.files[0];
    setResult(null);

    if (selected && selected.type === 'application/pdf') {
      setFile(selected);
      setStatus({ type: 'selected', message: selected.name });
      return;
    }

    setFile(null);
    setStatus({ type: 'error', message: 'Please select a valid PDF file.' });
  };

  const uploadFile = async () => {
    if (!file) return;

    const formData = new FormData();
    formData.append('pdfFile', file);

    try {
      setStatus({ type: 'loading', message: 'Analyzing resume...' });
      const response = await axios.post('/api/upload', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });

      setResult(response.data.data);
      setStatus({
        type: 'success',
        message: 'Resume analyzed and recommendations are ready.',
      });
    } catch (err) {
      setStatus({
        type: 'error',
        message:
          err.response?.data?.message || 'Upload failed. Please try again.',
      });
      console.error(err);
    }
  };

  const syncRecommendationJob = (jobId, updates) => {
    setResult(current =>
      current
        ? {
            ...current,
            recommendations: (current.recommendations || []).map(item =>
              item.job?._id === jobId
                ? { ...item, job: { ...item.job, ...updates } }
                : item,
            ),
          }
        : current,
    );
  };

  const handleToggleSave = async job => {
    const nextActive = !job.isSaved;
    try {
      await axios.post('/api/profile/interactions', {
        jobId: job._id,
        type: 'saved',
        active: nextActive,
      });
      syncRecommendationJob(job._id, { isSaved: nextActive });
    } catch (err) {
      console.error('Save interaction error:', err);
      setStatus({ type: 'error', message: 'Failed to update saved jobs.' });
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
      syncRecommendationJob(job._id, { isApplied: true });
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

  const profile = result?.profile;
  const parsedResume = result?.parsedResume;
  const recommendations = result?.recommendations || [];

  return (
    <div className="min-h-screen bg-slate-950">
      <div className="max-w-6xl mx-auto px-4 py-10 space-y-8">
        <div className="max-w-2xl space-y-3">
          <h1 className="text-3xl font-semibold text-slate-100">
            Resume Intelligence
          </h1>
          <p className="text-slate-400">
            Upload a PDF resume and Caliber will infer skills, likely role
            families, seniority, and recommended jobs from the current feed.
          </p>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-[380px,1fr] gap-8">
          <div className="space-y-6">
            <div className="space-y-6 p-8 bg-slate-900 border border-slate-800 rounded-lg shadow-md">
              <div className="space-y-2">
                <h2 className="text-xl font-semibold text-slate-100">
                  Upload Resume
                </h2>
                <p className="text-sm text-slate-400">
                  PDF only. Your extracted profile is stored in your local
                  profile and used to rank jobs for future sessions.
                </p>
              </div>

              <div
                className={`relative group border-2 border-dashed rounded-lg p-10 transition-colors flex flex-col items-center justify-center gap-4 focus-within:ring-2 focus-within:ring-accent ${
                  file
                    ? 'border-accent bg-accent/5'
                    : 'border-slate-800 hover:border-slate-700'
                }`}
              >
                <input
                  type="file"
                  accept=".pdf"
                  aria-label="Upload resume PDF"
                  onChange={onFileChange}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                />

                <div className="p-4 bg-slate-950 rounded-full border border-slate-800 group-hover:border-accent transition-colors">
                  <Upload
                    className={`w-6 h-6 ${file ? 'text-accent' : 'text-slate-500'}`}
                  />
                </div>

                <div className="text-center">
                  <p className="text-slate-100 font-medium">
                    {file ? file.name : 'Click to upload or drag and drop'}
                  </p>
                  <p className="text-xs text-slate-500 uppercase tracking-wider mt-1">
                    PDF Files only
                  </p>
                </div>
              </div>

              <button
                onClick={uploadFile}
                disabled={!file || status.type === 'loading'}
                className="w-full py-3 px-4 bg-accent text-white rounded-lg font-semibold hover:bg-accent/90 transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-md"
              >
                {status.type === 'loading'
                  ? 'Processing...'
                  : 'Run Recommendation Engine'}
              </button>

              {status.message && (
                <div
                  className={`flex items-center gap-2 text-sm font-medium p-3 rounded-md bg-slate-950 border border-slate-800 ${
                    status.type === 'error'
                      ? 'text-rose-500'
                      : status.type === 'success'
                        ? 'text-emerald-500'
                        : 'text-slate-400'
                  }`}
                >
                  {status.type === 'error' ? (
                    <AlertCircle size={16} />
                  ) : (
                    <CheckCircle2 size={16} />
                  )}
                  {status.message}
                </div>
              )}
            </div>

            {profile && (
              <div className="p-6 bg-slate-900 border border-slate-800 rounded-lg shadow-md space-y-5">
                <div className="flex items-center gap-3">
                  <Brain className="text-accent" size={20} />
                  <h3 className="text-lg font-semibold text-slate-100">
                    Extracted Profile
                  </h3>
                </div>

                <div>
                  <p className="text-xs uppercase tracking-wider text-slate-500 mb-2">
                    Suggested Roles
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {(profile.preferredRoles || []).map(role => (
                      <span
                        key={role}
                        className="inline-flex px-3 py-1 rounded-full text-sm bg-slate-950 border border-slate-800 text-slate-200"
                      >
                        {role}
                      </span>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="text-xs uppercase tracking-wider text-slate-500 mb-2">
                    Skills
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {(profile.skills || []).map(skill => (
                      <span
                        key={skill}
                        className="inline-flex px-3 py-1 rounded-full text-sm bg-accent/10 border border-accent/20 text-accent"
                      >
                        {skill}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="p-4 bg-slate-950 border border-slate-800 rounded-lg">
                    <p className="text-xs uppercase tracking-wider text-slate-500 mb-1">
                      Seniority
                    </p>
                    <p className="text-slate-100 font-medium capitalize">
                      {profile.seniority || 'unknown'}
                    </p>
                  </div>
                  <div className="p-4 bg-slate-950 border border-slate-800 rounded-lg">
                    <p className="text-xs uppercase tracking-wider text-slate-500 mb-1">
                      Completion
                    </p>
                    <p className="text-slate-100 font-medium">
                      {profile.profileCompletion || 0}%
                    </p>
                  </div>
                </div>

                {parsedResume?.inferred_roles?.length > 0 && (
                  <div>
                    <p className="text-xs uppercase tracking-wider text-slate-500 mb-2">
                      Role Confidence
                    </p>
                    <div className="space-y-2">
                      {parsedResume.inferred_roles.map(role => (
                        <div key={role.role}>
                          <div className="flex justify-between text-sm text-slate-300 mb-1">
                            <span>{role.role}</span>
                            <span>{Math.round(role.confidence * 100)}%</span>
                          </div>
                          <div className="h-2 bg-slate-950 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-accent rounded-full"
                              style={{ width: `${Math.round(role.confidence * 100)}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="space-y-6">
            <div className="p-6 bg-slate-900 border border-slate-800 rounded-lg shadow-md">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-xl font-semibold text-slate-100">
                    Recommended Jobs
                  </h2>
                  <p className="text-sm text-slate-400 mt-1">
                    Ranked results from the prototype recommendation engine,
                    using your extracted profile plus normalized jobs in the
                    current database.
                  </p>
                </div>
                {recommendations.length > 0 && (
                  <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-accent/10 border border-accent/20 rounded-full text-accent text-sm font-medium">
                    <Sparkles size={14} />
                    {recommendations.length} matches
                  </div>
                )}
              </div>
            </div>

            {!result && (
              <div className="border border-dashed border-slate-800 rounded-lg p-10 text-center text-slate-400">
                Upload a resume to generate your first personalized feed.
              </div>
            )}

            {result && recommendations.length === 0 && (
              <div className="border border-dashed border-slate-800 rounded-lg p-10 text-center text-slate-400">
                Your profile is ready, but there are not enough matching jobs in
                the current dataset yet. Scrape more jobs from the dashboard and
                try again.
                <div className="mt-4">
                  <Link
                    to="/dashboard"
                    className="inline-flex items-center px-4 py-2 bg-accent text-white rounded-lg hover:bg-accent/90 transition-colors"
                  >
                    Go to Dashboard
                  </Link>
                </div>
              </div>
            )}

            {recommendations.length > 0 && (
              <div className="grid grid-cols-1 gap-4">
                {recommendations.map(item => (
                  <JobCard
                    key={item.job._id}
                    job={item.job}
                    recommendation={item}
                    onSave={handleToggleSave}
                    onApply={handleApply}
                    onView={handleView}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
