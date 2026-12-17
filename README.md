<h1 align="center">Caliber</h1>

<p align="center">A single-user, localhost-only job aggregator that scrapes LinkedIn and Naukri and ranks jobs against your resume.</p>

---

[Quick start](#quick-start) · [What it does](#what-it-does) · [Project layout](#project-layout)

---

Caliber collects job postings from LinkedIn and Naukri into a local database
you can browse and filter. Once you upload a resume PDF, it builds a local
profile from it and ranks the jobs against your skills, roles, and
preferences, with a reason for each ranking. There are no accounts or cloud
sync: everything runs on your own machine.

## Quick start

Requires Node.js 20 or newer, Python 3.10 or newer, Rust (`cargo`), and a
MongoDB reachable at `MONGODB_URI`. Set up the backend config and install
everything, then start the API and the web interface in two terminals:

```bash
cp backend/.env.example backend/.env
npm --prefix backend install
npm --prefix frontend install
python3 -m venv .venv
.venv/bin/pip install -r caliber_intelligence/requirements.txt
.venv/bin/pip install selenium beautifulsoup4 lxml requests
cargo build --release --manifest-path crates/Cargo.toml
# terminal 1: API on http://127.0.0.1:5000
npm --prefix backend start
# terminal 2: web interface on http://localhost:5173
npm --prefix frontend run dev
```

Then open `http://localhost:5173` in your browser.

Gotcha: this is a localhost-only app — the server binds to `127.0.0.1` by
default. Do not expose it to a network. Scraping also needs a local Chrome
or Firefox for the Naukri scraper, and the sites' pages change over time, so
scraping selectors may need updates.

## What it does

- Browse and filter scraped jobs by source, company, location, role family,
  remote and employment type, seniority, and salary range, with job detail
  pages and CSV export.
- Scrape LinkedIn and Naukri (in the background too, with polling) from the
  interface or the API.
- Upload a resume PDF to build a profile (skills, roles, seniority) and get
  ranked recommendations; edit preferences and track saved, applied, and
  viewed jobs.

The parts are: [frontend](frontend) (React and Vite web interface),
[backend](backend) (Node and Express API, `npm start` runs `server.js`),
[crates](crates) (Rust sidecar programs for normalising jobs, ranking,
resume parsing, and LinkedIn scraping), and [caliber_intelligence](caliber_intelligence)
(Python resume extraction; see its [README](caliber_intelligence/README.md)).
`naukri.py` at the root is the Naukri scraper.

## Project layout

```
Caliber/
├── frontend/              # React web interface (Vite)
├── backend/               # Express API server
├── crates/                # Rust sidecars (normalize, rank, resume, scrape)
├── caliber_intelligence/  # Python resume extraction and taxonomy
├── naukri.py              # Naukri scraper
└── pyproject.toml         # Python project dependencies
```
