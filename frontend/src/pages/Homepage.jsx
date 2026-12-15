import { Link } from 'react-router-dom';
import Header from '../components/Header';
import { JobSheetHeader } from '../components/JobCard';

const SAMPLE_ROWS = [
  {
    score: 82,
    title: 'Frontend Engineer',
    company: 'Razorpay',
    meta: 'Bengaluru · Hybrid · React, TypeScript, SQL',
    salary: '₹12–18 LPA',
    posted: '2d ago',
    fresh: true,
    source: 'LinkedIn',
  },
  {
    score: 64,
    title: 'Data Analyst',
    company: 'Freshworks',
    meta: 'Chennai · Remote · Python, SQL, Pandas',
    salary: 'Not disclosed',
    posted: '5d ago',
    fresh: false,
    source: 'Naukri',
  },
];

const STEPS = [
  ['Fetch', 'Caliber collects live postings from LinkedIn and Naukri.'],
  ['Normalize', 'Skills, salary, role family, seniority, and location are extracted into one shape.'],
  ['Rank', 'Upload a resume once; the Rust engine scores every job against your profile.'],
  ['Apply', 'Shortlist with save, then apply on the original posting.'],
];

export default function Homepage() {
  return (
    <div className="min-h-screen flex flex-col">
      <Header />

      <main id="main-content" className="flex-1 w-full max-w-[1200px] mx-auto px-4 py-10 sm:py-14">
        <div className="max-w-2xl">
          <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-ink leading-tight">
            Every job from LinkedIn and Naukri, on one sheet.
          </h1>
          <p className="text-lg text-fade mt-4 leading-relaxed">
            Upload a resume and Caliber ranks the sheet against it, so the jobs
            worth your time float to the top.
          </p>
          <div className="flex flex-wrap gap-3 mt-6">
            <Link to="/jobs" className="btn-primary px-5 py-2.5 text-base">
              Open jobs
            </Link>
            <Link to="/upload" className="btn-secondary px-5 py-2.5 text-base">
              Upload resume
            </Link>
          </div>

          <ul className="mt-8 space-y-2 text-[15px] text-ink">
            <li className="flex items-center gap-2.5">
              <span aria-hidden="true" className="w-2.5 h-2.5 bg-marker shrink-0" />
              2 sources — LinkedIn and Naukri
            </li>
            <li className="flex items-center gap-2.5">
              <span aria-hidden="true" className="w-2.5 h-2.5 bg-marker shrink-0" />
              Stored on this machine — no account, nothing leaves localhost
            </li>
            <li className="flex items-center gap-2.5">
              <span aria-hidden="true" className="w-2.5 h-2.5 bg-marker shrink-0" />
              Ranked against your resume by a Rust engine
            </li>
          </ul>
        </div>

        <div className="sheet mt-12 max-w-3xl" aria-label="Preview of a job listing sheet">
          <JobSheetHeader scored />
          {SAMPLE_ROWS.map(row => (
            <div
              key={row.title}
              className="grid grid-cols-[52px_minmax(0,1fr)] lg:grid-cols-[64px_minmax(0,1fr)_150px_90px_110px_100px] items-center gap-3 lg:gap-4 px-4 py-3 border-b border-line last:border-b-0"
            >
              <div>
                <div className="text-[20px] leading-6 font-bold tabular-nums text-pine">{row.score}%</div>
                <div className="h-[3px] mt-1 rounded bg-line">
                  <div className="h-full rounded bg-marker" style={{ width: `${row.score}%` }} />
                </div>
              </div>
              <div className="min-w-0">
                <p className="text-[17px] font-bold text-ink truncate">{row.title}</p>
                <p className="text-sm font-semibold text-ink">{row.company}</p>
                <p className="text-[13px] text-fade truncate">{row.meta}</p>
              </div>
              <span className={`hidden lg:block text-right tabular-nums ${row.salary === 'Not disclosed' ? 'text-sm text-fade' : 'text-[15px] font-bold text-ink'}`}>
                {row.salary}
              </span>
              <span className="hidden lg:flex items-center gap-1.5 text-[13px] text-fade">
                {row.fresh && <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-marker" />}
                {row.posted}
              </span>
              <span className={`hidden lg:block text-sm font-semibold ${row.source === 'LinkedIn' ? 'text-li' : 'text-ink border-l-[3px] border-marker pl-2'}`}>
                {row.source}
              </span>
              <span className="hidden lg:block text-right text-[13px] text-fade">Match</span>
            </div>
          ))}
        </div>

        <section aria-labelledby="how-it-works" className="mt-16 max-w-3xl">
          <h2 id="how-it-works" className="text-2xl font-bold text-ink mb-5">
            How it works
          </h2>
          <ol className="space-y-4">
            {STEPS.map(([title, body], i) => (
              <li key={title} className="flex gap-4">
                <span
                  aria-hidden="true"
                  className="shrink-0 w-8 h-8 rounded bg-pine text-white font-bold tabular-nums flex items-center justify-center"
                >
                  {i + 1}
                </span>
                <div>
                  <h3 className="font-bold text-ink">{title}</h3>
                  <p className="text-fade leading-relaxed">{body}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>
      </main>

      <footer className="border-t border-line py-8">
        <div className="max-w-[1200px] mx-auto px-4 flex flex-col sm:flex-row gap-4 sm:items-center sm:justify-between text-sm text-fade">
          <p>&copy; {new Date().getFullYear()} Caliber. All rights reserved.</p>
          <nav aria-label="Footer" className="flex flex-wrap gap-x-5 gap-y-2">
            <Link to="/jobs" className="hover:text-ink">Browse jobs</Link>
            <Link to="/dashboard" className="hover:text-ink">Dashboard</Link>
            <Link to="/upload" className="hover:text-ink">Upload resume</Link>
            <Link to="/saved" className="hover:text-ink">Saved jobs</Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
