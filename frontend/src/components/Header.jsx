import { useState } from 'react';
import { Zap, Briefcase, Menu, X } from 'lucide-react';
import { Link, NavLink } from 'react-router-dom';

const NAV_LINKS = [
  { to: '/jobs', label: 'Jobs' },
  { to: '/dashboard', label: 'Dashboard' },
  { to: '/upload', label: 'Resume' },
  { to: '/saved', label: 'Saved' },
  { to: '/profile', label: 'Profile' },
];

const SOURCES = [
  { id: 'linkedin', label: 'LinkedIn' },
  { id: 'naukri', label: 'Naukri' },
];

export default function Header({
  onScrape,
  scrapingLinkedIn = false,
  scrapingNaukri = false,
}) {
  const [showMenu, setShowMenu] = useState(false);
  const isAnyScraping = scrapingLinkedIn || scrapingNaukri;
  const busyBySource = { linkedin: scrapingLinkedIn, naukri: scrapingNaukri };

  const handleScrape = async source => {
    await onScrape(source);
    setShowMenu(false);
  };

  const scrapeButton = (source, className) => (
    <button
      key={source.id}
      type="button"
      onClick={() => handleScrape(source.id)}
      disabled={isAnyScraping}
      className={className}
      title={
        busyBySource[source.id]
          ? `Scraping ${source.label}...`
          : isAnyScraping
            ? 'Another scrape in progress'
            : `Scrape ${source.label} jobs`
      }
    >
      <Zap
        size={14}
        aria-hidden="true"
        className={busyBySource[source.id] ? 'animate-spin' : ''}
      />
      <span>{busyBySource[source.id] ? 'Scraping...' : source.label}</span>
    </button>
  );

  const navLinkClass = ({ isActive }) =>
    `px-3 py-2 text-sm font-medium transition-colors ${
      isActive
        ? 'text-ink underline decoration-marker decoration-[3px] underline-offset-8'
        : 'text-fade hover:text-ink'
    }`;

  return (
    <header className="bg-sheet border-b border-line sticky top-0 z-50">
      <div className="max-w-[1200px] mx-auto px-4 h-14 flex items-center justify-between gap-4">
        <Link to="/" className="flex items-center gap-2 shrink-0">
          <span className="bg-pine text-white p-1.5 rounded-md">
            <Briefcase size={18} aria-hidden="true" />
          </span>
          <span className="text-xl font-bold text-ink">Caliber</span>
        </Link>

        <nav aria-label="Primary" className="hidden lg:flex items-center gap-1">
          {NAV_LINKS.map(link => (
            <NavLink key={link.to} to={link.to} className={navLinkClass}>
              {link.label}
            </NavLink>
          ))}
          {onScrape &&
            SOURCES.map(source =>
              scrapeButton(
                source,
                'ml-2 btn-secondary px-3 py-1.5 whitespace-nowrap',
              ),
            )}
        </nav>

        <button
          className="lg:hidden p-2.5 text-fade hover:text-ink"
          onClick={() => setShowMenu(!showMenu)}
          type="button"
          aria-label="Toggle menu"
          aria-expanded={showMenu}
          aria-controls="mobile-nav"
        >
          {showMenu ? <X size={24} aria-hidden="true" /> : <Menu size={24} aria-hidden="true" />}
        </button>
      </div>

      {showMenu && (
        <div id="mobile-nav" className="lg:hidden border-t border-line bg-sheet">
          <nav aria-label="Mobile" className="px-4 py-4 space-y-2">
            {onScrape &&
              SOURCES.map(source => scrapeButton(source, 'btn-secondary w-full'))}
            {[...NAV_LINKS, { to: '/', label: 'Home' }].map(link => (
              <NavLink
                key={link.to}
                to={link.to}
                onClick={() => setShowMenu(false)}
                className={({ isActive }) =>
                  `block px-4 py-2.5 rounded-md border border-line text-sm font-medium ${
                    isActive ? 'bg-paper text-ink' : 'text-fade hover:text-ink'
                  }`
                }
              >
                {link.label}
              </NavLink>
            ))}
          </nav>
        </div>
      )}
    </header>
  );
}
