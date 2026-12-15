import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import {
  Upload,
  CheckCircle2,
  AlertCircle,
  FileText,
  Brain,
} from 'lucide-react';
import Header from '../components/Header';
import JobCard, { JobSheetHeader } from '../components/JobCard';
import { postInteraction } from '../lib/interactions';

export default function PDFUploader() {
  const [file, setFile] = useState(null);
  const [status, setStatus] = useState({ type: 'idle', message: '' });
  const [result, setResult] = useState(null);
  const [dragging, setDragging] = useState(false);
  const viewedJobIdsRef = useRef(new Set());

  const pickFile = selected => {
    setResult(null);

    if (selected && selected.type === 'application/pdf') {
      setFile(selected);
      setStatus({ type: 'selected', message: selected.name });
      return;
    }

    setFile(null);
    setStatus({ type: 'error', message: 'Please select a valid PDF file.' });
  };

  const onFileChange = event => {
    pickFile(event.target.files[0]);
  };

  const onDrop = event => {
    event.preventDefault();
    setDragging(false);
    pickFile(event.dataTransfer.files?.[0]);
  };

  const uploadFile = async () => {
    if (!file) return;

    const formData = new FormData();
    formData.append('pdfFile', file);

    try {
      setStatus({ type: 'loading', message: 'Analyzing resume…' });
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
      await postInteraction(job._id, 'saved', nextActive);
      syncRecommendationJob(job._id, { isSaved: nextActive });
    } catch (err) {
      console.error('Save interaction error:', err);
      setStatus({ type: 'error', message: 'Failed to update saved jobs.' });
    }
  };

  const handleApply = async job => {
    if (job.isApplied) return;
    try {
      await postInteraction(job._id, 'applied', true);
      syncRecommendationJob(job._id, { isApplied: true });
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

  const profile = result?.profile;
  const parsedResume = result?.parsedResume;
  const recommendations = result?.recommendations || [];

  const sectionLabel = 'text-[13px] font-semibold text-ink mb-2';

  return (
    <div className="min-h-screen">
      <Header />
      <main id="main-content" className="max-w-[1200px] mx-auto px-4 py-8 space-y-8">
        <div className="max-w-2xl space-y-2">
          <h1 className="text-[28px] leading-8 font-bold text-ink">
            Resume intelligence
          </h1>
          <p className="text-fade">
            Upload a PDF resume and Caliber will infer skills, likely role
            families, seniority, and recommended jobs from the current feed.
          </p>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-[380px,minmax(0,1fr)] gap-6 items-start">
          <div className="space-y-6">
            <div className="sheet p-6 space-y-6">
              <div className="space-y-2">
                <h2 className="text-xl font-semibold text-ink">
                  Upload resume
                </h2>
                <p className="text-sm text-fade">
                  PDF only. Your extracted profile is stored in your local
                  profile and used to rank jobs for future sessions.
                </p>
              </div>

              <div
                onDragOver={event => {
                  event.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={onDrop}
                className={`relative group border-2 border-dashed rounded-lg p-10 transition-colors flex flex-col items-center justify-center gap-4 focus-within:ring-2 focus-within:ring-pine ${
                  dragging
                    ? 'border-pine bg-paper'
                    : file
                      ? 'border-pine bg-paper'
                      : 'border-line hover:border-pine'
                }`}
              >
                <input
                  type="file"
                  accept=".pdf"
                  aria-label="Upload resume PDF"
                  onChange={onFileChange}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                />

                <div className="p-4 bg-sheet rounded-full border border-line group-hover:border-pine transition-colors">
                  <Upload
                    aria-hidden="true"
                    className={`w-6 h-6 ${file ? 'text-pine' : 'text-fade'}`}
                  />
                </div>

                <div className="text-center">
                  <p className="text-ink font-medium">
                    {file ? file.name : 'Click to upload or drag and drop'}
                  </p>
                  <p className="text-xs text-fade mt-1">
                    PDF files only
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={uploadFile}
                disabled={!file || status.type === 'loading'}
                className="btn-primary w-full py-2.5"
              >
                {status.type === 'loading'
                  ? 'Processing…'
                  : 'Run recommendation engine'}
              </button>

              {status.message && (
                <div
                  role="status"
                  aria-live="polite"
                  className={`banner mb-0 ${
                    status.type === 'error' ? 'border-l-danger' : 'border-l-pine'
                  }`}
                >
                  {status.type === 'error' ? (
                    <AlertCircle size={16} aria-hidden="true" className="text-danger shrink-0" />
                  ) : status.type === 'success' ? (
                    <CheckCircle2 size={16} aria-hidden="true" className="text-pine shrink-0" />
                  ) : (
                    <FileText size={16} aria-hidden="true" className="text-fade shrink-0" />
                  )}
                  <span className="text-sm">{status.message}</span>
                </div>
              )}
            </div>

            {profile && (
              <div className="sheet p-6 space-y-5">
                <div className="flex items-center gap-3">
                  <Brain className="text-pine" size={20} aria-hidden="true" />
                  <h3 className="text-lg font-semibold text-ink">
                    Extracted profile
                  </h3>
                </div>

                <div>
                  <p className={sectionLabel}>Suggested roles</p>
                  <div className="flex flex-wrap gap-2">
                    {(profile.preferredRoles || []).map(role => (
                      <span
                        key={role}
                        className="inline-flex px-3 py-1 rounded text-sm bg-paper border border-line text-ink"
                      >
                        {role}
                      </span>
                    ))}
                  </div>
                </div>

                <div>
                  <p className={sectionLabel}>Skills</p>
                  <div className="flex flex-wrap gap-2">
                    {(profile.skills || []).map(skill => (
                      <span
                        key={skill}
                        className="inline-flex px-3 py-1 rounded text-sm bg-paper border border-line text-ink"
                      >
                        {skill}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="p-4 bg-paper border border-line rounded-lg">
                    <p className="text-[13px] font-semibold text-fade mb-1">
                      Seniority
                    </p>
                    <p className="text-ink font-medium capitalize">
                      {profile.seniority || 'unknown'}
                    </p>
                  </div>
                  <div className="p-4 bg-paper border border-line rounded-lg">
                    <p className="text-[13px] font-semibold text-fade mb-1">
                      Completion
                    </p>
                    <p className="text-ink font-medium tabular-nums">
                      {profile.profileCompletion || 0}%
                    </p>
                  </div>
                </div>

                {parsedResume?.inferred_roles?.length > 0 && (
                  <div>
                    <p className={sectionLabel}>Role confidence</p>
                    <div className="space-y-3">
                      {parsedResume.inferred_roles.map(role => (
                        <div key={role.role}>
                          <div className="flex justify-between text-sm text-ink mb-1">
                            <span>{role.role}</span>
                            <span className="tabular-nums">{Math.round(role.confidence * 100)}%</span>
                          </div>
                          <div
                            role="progressbar"
                            aria-label={`${role.role} confidence`}
                            aria-valuenow={Math.round(role.confidence * 100)}
                            aria-valuemin="0"
                            aria-valuemax="100"
                            className="h-2 bg-line rounded-full overflow-hidden"
                          >
                            <div
                              className="h-full bg-pine rounded-full"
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

          <div className="space-y-6 min-w-0">
            <div className="sheet px-6 py-4">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-xl font-semibold text-ink">
                    Recommended jobs
                  </h2>
                  <p className="text-sm text-fade mt-1">
                    Ranked results using your extracted profile plus normalized
                    jobs in the current database.
                  </p>
                </div>
                {recommendations.length > 0 && (
                  <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-paper border border-line rounded-md text-pine text-sm font-medium shrink-0 tabular-nums">
                    {recommendations.length} matches
                  </div>
                )}
              </div>
            </div>

            {!result && (
              <div className="border border-dashed border-line rounded-lg p-10 text-center text-fade bg-sheet">
                Upload a resume to generate your first personalized feed.
              </div>
            )}

            {result && recommendations.length === 0 && (
              <div className="border border-dashed border-line rounded-lg p-10 text-center text-fade bg-sheet">
                Your profile is ready, but there are not enough matching jobs in
                the current dataset yet. Fetch more jobs from the dashboard and
                try again.
                <div className="mt-4">
                  <Link to="/dashboard" className="btn-primary">
                    Go to dashboard
                  </Link>
                </div>
              </div>
            )}

            {recommendations.length > 0 && (
              <div className="sheet">
                <JobSheetHeader scored />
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
      </main>
    </div>
  );
}
