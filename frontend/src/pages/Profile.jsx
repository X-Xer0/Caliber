import { useEffect, useState } from 'react';
import axios from 'axios';
import { Link } from 'react-router-dom';
import Header from '../components/Header';
import { scrapeJobs } from '../lib/scrape';

const SENIORITIES = ['unknown', 'internship', 'entry', 'junior', 'mid', 'senior'];
const REMOTE_OPTIONS = ['remote', 'hybrid', 'onsite'];
const EMPLOYMENT_OPTIONS = ['internship', 'full_time', 'part_time', 'contract'];

const splitList = text =>
  text
    .split(',')
    .map(item => item.trim())
    .filter(Boolean);

export default function Profile() {
  const [profile, setProfile] = useState(null);
  const [loaded, setLoaded] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState({ type: 'idle', message: '' });
  const [form, setForm] = useState({
    skills: '',
    preferredRoles: '',
    preferredLocations: '',
    remotePreferences: [],
    employmentTypes: [],
    seniority: 'unknown',
  });

  const load = async () => {
    setLoading(true);
    setLoadFailed(false);
    try {
      const response = await axios.get('/api/profile/');
      if (response.data.success) {
        const data = response.data.data.profile;
        setProfile(data);
        setLoaded(true);
        setForm({
          skills: (data.skills || []).join(', '),
          preferredRoles: (data.preferredRoles || []).join(', '),
          preferredLocations: (data.preferredLocations || []).join(', '),
          remotePreferences: data.remotePreferences || [],
          employmentTypes: data.employmentTypes || [],
          seniority: data.seniority || 'unknown',
        });
      } else {
        setLoadFailed(true);
      }
    } catch (err) {
      console.error('Failed to load profile:', err);
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const toggleInList = (field, value) => {
    setForm(current => ({
      ...current,
      [field]: current[field].includes(value)
        ? current[field].filter(item => item !== value)
        : [...current[field], value],
    }));
  };

  const handleSave = async event => {
    event.preventDefault();
    setSaving(true);
    setStatus({ type: 'idle', message: '' });
    try {
      const response = await axios.put('/api/profile/preferences', {
        skills: splitList(form.skills),
        preferredRoles: splitList(form.preferredRoles),
        preferredRoleFamilies: profile?.preferredRoleFamilies || [],
        preferredLocations: splitList(form.preferredLocations),
        remotePreferences: form.remotePreferences,
        employmentTypes: form.employmentTypes,
        seniority: form.seniority,
      });
      if (response.data.success) {
        setProfile(response.data.data.profile);
        setStatus({ type: 'success', message: 'Preferences saved.' });
      }
    } catch (err) {
      console.error('Failed to save profile:', err);
      setStatus({
        type: 'error',
        message: err.response?.data?.message || 'Failed to save preferences.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleScrape = async source => {
    try {
      await scrapeJobs(source);
    } catch (err) {
      console.error('Scrape failed:', err);
    }
  };

  const inputClass = 'input-field';
  const labelClass = 'block text-[13px] font-semibold text-ink mb-1.5';

  return (
    <div className="min-h-screen">
      <Header onScrape={handleScrape} />
      <main id="main-content" className="max-w-3xl mx-auto px-4 py-8">
        <h1 className="text-[28px] leading-8 font-bold text-ink mb-2">Your profile</h1>
        <p className="text-fade mb-6">
          Edit the preferences used to rank jobs. Resume upload sets the
          starting values on the <Link to="/upload" className="text-pine font-medium hover:underline">upload page</Link>.
        </p>

        {loading ? (
          <p role="status" className="text-fade">Loading your profile…</p>
        ) : loadFailed || !loaded ? (
          <div className="sheet p-8 text-center">
            <p className="text-ink mb-1">Couldn’t load your profile.</p>
            <p className="text-sm text-fade mb-4">
              Nothing was changed. The form stays hidden until your saved
              preferences load, so a failed request can’t overwrite them.
            </p>
            <button type="button" onClick={load} className="btn-secondary">
              Retry
            </button>
          </div>
        ) : (
          <form onSubmit={handleSave} className="sheet p-6 space-y-6">
            {profile && (
              <div>
                <div className="flex justify-between text-sm text-fade mb-1">
                  <span>Profile completion</span>
                  <span className="tabular-nums">{profile.profileCompletion ?? 0}%</span>
                </div>
                <div
                  role="progressbar"
                  aria-label="Profile completion"
                  aria-valuenow={profile.profileCompletion ?? 0}
                  aria-valuemin="0"
                  aria-valuemax="100"
                  className="h-2 rounded-full bg-line"
                >
                  <div
                    className="h-2 rounded-full bg-pine"
                    style={{ width: `${profile.profileCompletion ?? 0}%` }}
                  />
                </div>
                {(profile.inferredRoles || []).length > 0 && (
                  <p className="text-sm text-fade mt-2">
                    Inferred from resume:{' '}
                    {profile.inferredRoles
                      .map(role => `${role.role} (${Math.round((role.confidence || 0) * 100)}%)`)
                      .join(', ')}
                  </p>
                )}
              </div>
            )}

            <div>
              <label htmlFor="profile-skills" className={labelClass}>Skills (comma separated)</label>
              <input
                id="profile-skills"
                type="text"
                className={inputClass}
                value={form.skills}
                onChange={e => setForm({ ...form, skills: e.target.value })}
                placeholder="e.g., React, Python, SQL"
              />
            </div>

            <div>
              <label htmlFor="profile-roles" className={labelClass}>Preferred roles (comma separated)</label>
              <input
                id="profile-roles"
                type="text"
                className={inputClass}
                value={form.preferredRoles}
                onChange={e => setForm({ ...form, preferredRoles: e.target.value })}
                placeholder="e.g., Frontend Developer, Backend Developer"
              />
            </div>

            <div>
              <label htmlFor="profile-locations" className={labelClass}>Preferred locations (comma separated)</label>
              <input
                id="profile-locations"
                type="text"
                className={inputClass}
                value={form.preferredLocations}
                onChange={e => setForm({ ...form, preferredLocations: e.target.value })}
                placeholder="e.g., Pune, Bengaluru"
              />
            </div>

            <div>
              <label htmlFor="profile-seniority" className={labelClass}>Seniority</label>
              <select
                id="profile-seniority"
                className={inputClass}
                value={form.seniority}
                onChange={e => setForm({ ...form, seniority: e.target.value })}
              >
                {SENIORITIES.map(level => (
                  <option key={level} value={level}>{level}</option>
                ))}
              </select>
            </div>

            <fieldset>
              <legend className={labelClass}>Remote preferences</legend>
              <div className="flex gap-4">
                {REMOTE_OPTIONS.map(option => (
                  <label key={option} className="flex items-center gap-2 text-ink">
                    <input
                      type="checkbox"
                      checked={form.remotePreferences.includes(option)}
                      onChange={() => toggleInList('remotePreferences', option)}
                    />
                    {option}
                  </label>
                ))}
              </div>
            </fieldset>

            <fieldset>
              <legend className={labelClass}>Employment types</legend>
              <div className="flex flex-wrap gap-4">
                {EMPLOYMENT_OPTIONS.map(option => (
                  <label key={option} className="flex items-center gap-2 text-ink">
                    <input
                      type="checkbox"
                      checked={form.employmentTypes.includes(option)}
                      onChange={() => toggleInList('employmentTypes', option)}
                    />
                    {option.replace('_', ' ')}
                  </label>
                ))}
              </div>
            </fieldset>

            {status.message && (
              <p
                role="status"
                aria-live="polite"
                className={status.type === 'error' ? 'text-danger' : 'text-pine font-medium'}
              >
                {status.message}
              </p>
            )}

            <button
              type="submit"
              disabled={saving}
              className="btn-primary px-5 py-2.5"
            >
              {saving ? 'Saving…' : 'Save preferences'}
            </button>
          </form>
        )}
      </main>
    </div>
  );
}
