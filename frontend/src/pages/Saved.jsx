import { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { Link } from 'react-router-dom';
import Header from '../components/Header';
import JobCard from '../components/JobCard';
import '../App.css';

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

  const postInteraction = async (job, type, active) => {
    await axios.post('/api/profile/interactions', {
      jobId: job._id,
      type,
      active,
    });
  };

  const handleToggleSave = async job => {
    const nextActive = !job.isSaved;
    setInteractionState(state => ({ ...state, [job._id]: true }));
    try {
      await postInteraction(job, 'saved', nextActive);
      setLibrary(current => ({
        ...current,
        saved: nextActive
          ? [{ job: { ...job, isSaved: true }, at: new Date().toISOString() }, ...current.saved]
          : current.saved.filter(item => item.job._id !== job._id),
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
      await postInteraction(job, 'applied', true);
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
      await postInteraction(job, 'viewed', true);
    } catch (err) {
      console.error('View interaction error:', err);
    }
  };

  const handleScrape = async source => {
    try {
      await axios.post(`/api/scrape/${source}`, {
        keyword: 'developer',
        location: 'India',
      });
      await fetchLibrary();
    } catch (err) {
      console.error('Scrape failed:', err);
    }
  };

  const renderSection = (title, items, decorate) => (
    <section className="mb-10">
      <h2 className="text-xl font-bold text-slate-100 mb-4">
        {title} <span className="text-slate-500 text-base">({items.length})</span>
      </h2>
      {items.length === 0 ? (
        <p className="text-slate-400">
          Nothing here yet. <Link to="/jobs" className="text-accent hover:underline">Browse jobs</Link>
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {items.map(item => (
            <div key={item.job._id}>
              {item.at && (
                <p className="text-xs text-slate-500 mb-1">
                  {title === 'Saved' ? 'Saved' : title === 'Applied' ? 'Applied' : 'Viewed'}{' '}
                  {new Date(item.at).toLocaleDateString()}
                </p>
              )}
              <JobCard
                job={decorate(item.job)}
                onSave={handleToggleSave}
                onApply={handleApply}
                onView={handleView}
                saving={Boolean(interactionState[item.job._id])}
              />
            </div>
          ))}
        </div>
      )}
    </section>
  );

  return (
    <div className="min-h-screen bg-slate-950">
      <Header onScrape={handleScrape} />
      <main className="max-w-5xl mx-auto px-4 py-8">
        <h1 className="text-3xl font-bold text-slate-100 mb-2">Your library</h1>
        <p className="text-slate-400 mb-8">
          Saved and applied jobs on this machine, newest first.
        </p>

        {error && (
          <div className="mb-6 rounded-lg border border-red-800 bg-red-950 px-4 py-3 text-red-200">
            {error}
          </div>
        )}

        {loading ? (
          <p className="text-slate-400">Loading your library…</p>
        ) : (
          <>
            {renderSection('Saved', library.saved, job => ({ ...job, isSaved: true }))}
            {renderSection('Applied', library.applied, job => ({ ...job, isApplied: true }))}
            {renderSection('Recently viewed', library.viewed.slice(0, 10), job => job)}
          </>
        )}
      </main>
    </div>
  );
}
