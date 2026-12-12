import { useState } from 'react';
import { Zap, Briefcase, Menu, X } from 'lucide-react';
import { Link } from 'react-router-dom';

export default function Header({
  onScrape,
  scrapingLinkedIn = false,
  scrapingNaukri = false,
}) {
  const [showMenu, setShowMenu] = useState(false);
  const isAnyScraping = scrapingLinkedIn || scrapingNaukri;

  const handleScrape = async source => {
    await onScrape(source);
    setShowMenu(false);
  };

  return (
    <header className="bg-slate-900 border-b border-slate-800 sticky top-0 z-50">
      <div className="max-w-7xl mx-auto px-4 py-4 flex items-center justify-between">
        {/* Logo */}
        <Link
          to="/"
          className="flex items-center gap-2 hover:opacity-80 transition-opacity"
        >
          <div className="bg-accent p-2 rounded-lg">
            <Briefcase className="text-white" size={24} />
          </div>
          <h1 className="text-2xl font-bold text-slate-100 hidden sm:block">
            Caliber
          </h1>
        </Link>

        {/* Desktop Menu */}
        <nav className="hidden sm:flex items-center gap-3">
          <Link
            to="/jobs"
            className="px-4 py-2 text-slate-300 hover:text-slate-100 transition-colors"
          >
            Jobs
          </Link>
          <Link
            to="/dashboard"
            className="px-4 py-2 text-slate-300 hover:text-slate-100 transition-colors"
          >
            Dashboard
          </Link>
          <Link
            to="/upload"
            className="px-4 py-2 text-slate-300 hover:text-slate-100 transition-colors"
          >
            Resume
          </Link>
          <Link
            to="/saved"
            className="px-4 py-2 text-slate-300 hover:text-slate-100 transition-colors"
          >
            Saved
          </Link>
          <Link
            to="/profile"
            className="px-4 py-2 text-slate-300 hover:text-slate-100 transition-colors"
          >
            Profile
          </Link>
          <button
            onClick={() => handleScrape('linkedin')}
            disabled={isAnyScraping}
            className="auth-button flex items-center justify-center gap-2 px-6 py-3 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
            title={
              scrapingLinkedIn
                ? 'Scraping LinkedIn...'
                : isAnyScraping
                  ? 'Another scrape in progress'
                  : 'Scrape LinkedIn jobs'
            }
          >
            <Zap size={18} className={scrapingLinkedIn ? 'animate-spin' : ''} />
            <span>{scrapingLinkedIn ? 'Scraping...' : 'Scrape LinkedIn'}</span>
          </button>
          <button
            onClick={() => handleScrape('naukri')}
            disabled={isAnyScraping}
            className="auth-button flex items-center justify-center gap-2 px-6 py-3 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
            title={
              scrapingNaukri
                ? 'Scraping Naukri...'
                : isAnyScraping
                  ? 'Another scrape in progress'
                  : 'Scrape Naukri jobs'
            }
          >
            <Zap size={18} className={scrapingNaukri ? 'animate-spin' : ''} />
            <span>{scrapingNaukri ? 'Scraping...' : 'Scrape Naukri'}</span>
          </button>
        </nav>

        {/* Mobile Menu Button */}
        <button
          className="sm:hidden p-2 text-slate-400 hover:text-slate-100"
          onClick={() => setShowMenu(!showMenu)}
          type="button"
          aria-label="Toggle menu"
        >
          {showMenu ? <X size={24} /> : <Menu size={24} />}
        </button>
      </div>

      {/* Mobile Menu */}
      {showMenu && (
        <div className="sm:hidden border-t border-slate-800 bg-slate-950">
          <div className="px-4 py-4 space-y-3">
            <button
              onClick={() => handleScrape('linkedin')}
              disabled={isAnyScraping}
              className="w-full auth-button flex items-center justify-center gap-2 px-6 py-3 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
              type="button"
            >
              <Zap
                size={18}
                className={scrapingLinkedIn ? 'animate-spin' : ''}
              />
              <span>
                {scrapingLinkedIn ? 'Scraping...' : 'Scrape LinkedIn'}
              </span>
            </button>
            <button
              onClick={() => handleScrape('naukri')}
              disabled={isAnyScraping}
              className="w-full auth-button flex items-center justify-center gap-2 px-6 py-3 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
              type="button"
            >
              <Zap size={18} className={scrapingNaukri ? 'animate-spin' : ''} />
              <span>{scrapingNaukri ? 'Scraping...' : 'Scrape Naukri'}</span>
            </button>
            <Link
              to="/jobs"
              className="w-full px-6 py-3 bg-slate-900 border border-slate-800 text-slate-300 rounded-lg hover:bg-slate-800 transition-colors flex items-center justify-center gap-2"
              onClick={() => setShowMenu(false)}
            >
              Browse Jobs
            </Link>
            <Link
              to="/dashboard"
              className="w-full px-6 py-3 bg-slate-900 border border-slate-800 text-slate-300 rounded-lg hover:bg-slate-800 transition-colors flex items-center justify-center gap-2"
              onClick={() => setShowMenu(false)}
            >
              Dashboard
            </Link>
            <Link
              to="/upload"
              className="w-full px-6 py-3 bg-slate-900 border border-slate-800 text-slate-300 rounded-lg hover:bg-slate-800 transition-colors flex items-center justify-center gap-2"
              onClick={() => setShowMenu(false)}
            >
              Resume
            </Link>
            <Link
              to="/saved"
              className="w-full px-6 py-3 bg-slate-900 border border-slate-800 text-slate-300 rounded-lg hover:bg-slate-800 transition-colors flex items-center justify-center gap-2"
              onClick={() => setShowMenu(false)}
            >
              Saved
            </Link>
            <Link
              to="/profile"
              className="w-full px-6 py-3 bg-slate-900 border border-slate-800 text-slate-300 rounded-lg hover:bg-slate-800 transition-colors flex items-center justify-center gap-2"
              onClick={() => setShowMenu(false)}
            >
              Profile
            </Link>
            <Link
              to="/"
              className="w-full px-6 py-3 bg-slate-900 border border-slate-800 text-slate-300 rounded-lg hover:bg-slate-800 transition-colors flex items-center justify-center gap-2"
              onClick={() => setShowMenu(false)}
            >
              Back to Home
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
