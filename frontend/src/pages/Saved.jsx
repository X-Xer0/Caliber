import { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { Link } from 'react-router-dom';
import Header from '../components/Header';
import JobCard, { JobSheetHeader } from '../components/JobCard';
import { postInteraction } from '../lib/interactions';
import { scrapeJobs } from '../lib/scrape';

export default function Saved() {
  const [library, setLibrary] = useState({ saved: [], applied: [], viewed: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [interactionState, setInteractionState] = useState({});
  const viewedJobIdsRef = useRef(new Set());

  const fetchLibrary = async () => {
    try {
      const response = await axios.get('/api/profile/saved');
      if (response.data.success) {
        setLibrary(response.data.data);
        setError('');
      }
    } catch (err) {
      console.error('Failed to load saved library:', err);
      setError('Failed to load your saved jobs.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLibrary();
  }, []);

  const handleToggleSave = async job => {
    const nextActive = !job.isSaved;
    setInteractionState(state => ({ ...state, [job._id]: true }));
    try {
      await postInteraction(job._id, 'saved', nextActive);
      setLibrary(current => ({
        ...current,
        saved: nextActive
          ? [{ job: { ...job, isSaved: true }, at: new Date().toISOString() }, ...current.saved]
          : current.saved.filter(item => item.job._id !== job._id),
        // Keep the same job's saved flag in sync in Applied/Viewed copies.
        applied: current.applied.map(item =>
          item.job._id === job._id ? { ...item, job: { ...item.job, isSaved: nextActive } } : item,
        ),
        viewed: current.viewed.map(item =>
          item.job._id === job._id ? { ...item, job: { ...item.job, isSaved: nextActive } } : item,
        ),
      }));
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
      setLibrary(current => ({
        ...current,
        applied: [
          { job: { ...job, isApplied: true }, at: new Date().toISOString() },
          ...current.applied.filter(item => item.job._id !== job._id),
        ],
      }));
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

  const handleScrape = async source => {
    try {
      await scrapeJobs(source);
    } catch (err) {
      console.error('Scrape failed:', err);
    }
  };

  const renderSection = (title, items, decorate, total = items.length) => (
    <section aria-label={title} className="mb-10">
      <h2 className="text-xl font-bold text-ink mb-4">
        {title} <span className="text-fade text-base tabular-nums">({total})</span>
      </h2>
      {items.length === 0 ? (
        <p className="text-fade">
          Nothing here yet. <Link to="/jobs" className="text-pine font-medium hover:underline">Browse jobs</Link>
        </p>
      ) : (
        <div className="sheet">
          <JobSheetHeader />
          {items.map(item => (
            <div key={item.job._id} className="border-b border-line last:border-b-0">
              <JobCard
                job={decorate(item.job)}
                onSave={handleToggleSave}
                onApply={handleApply}
                onView={handleView}
                saving={Boolean(interactionState[item.job._id])}
              />
              {item.at && (
                <p className="px-4 py-1.5 bg-paper border-t border-line text-xs text-fade">
                  {title === 'Saved' ? 'Saved' : title === 'Applied' ? 'Applied' : 'Viewed'}{' '}
                  {new Date(item.at).toLocaleDateString()}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );

  return (
    <div className="min-h-screen">
      <Header onScrape={handleScrape} />
      <main id="main-content" className="max-w-[1200px] mx-auto px-4 py-8">
        <h1 className="text-[28px] leading-8 font-bold text-ink mb-2">Your library</h1>
        <p className="text-fade mb-8">
          Saved and applied jobs on this machine, newest first.
        </p>

        {error && (
          <div role="alert" className="banner border-l-danger">
            {error}
          </div>
        )}

        {loading ? (
          <p role="status" className="text-fade">Loading your library…</p>
        ) : (
          <>
            {renderSection('Saved', library.saved, job => ({ ...job, isSaved: true }))}
            {renderSection('Applied', library.applied, job => ({ ...job, isApplied: true }))}
            {renderSection('Recently viewed', library.viewed.slice(0, 10), job => job, library.viewed.length)}
          </>
        )}
      </main>
    </div>
  );
}
