# Caliber

Caliber is a **single-user, localhost-only** job aggregator. It scrapes
job postings from LinkedIn and Naukri, normalizes them into MongoDB,
and — once you upload a resume — ranks them against your profile with
a Rust recommendation engine. There are no accounts, passwords, or
cloud sync: everything runs on your machine.

© 2026 X-Xer0. **All rights reserved.** No LICENSE file is included
and no license is granted; the source is published for visibility.
(Ultimate copyright in the underlying contributions remains with
their respective authors, whose commits are preserved in history.)

## Features

- Browse and filter scraped jobs (source, company, location, role
  family, remote type, employment type, seniority, salary range)
- Scrape LinkedIn and Naukri synchronously or as background runs
  with polling (`POST /api/scrape/*` with `{"async": true}`)
- Upload a resume PDF to build a local profile (skills, roles,
  seniority) and get ranked recommendations with reasons
- Edit preferences on the Profile page; track saved, applied, and
  viewed jobs in your library (`/saved`)
- Job detail pages, copy-link, and CSV export with formula-safe cells

## Architecture

```
Browser (React 18 + Vite 7, :5173, /api proxy)
  └─ Node/Express API (:5000, binds 127.0.0.1 by default)
       ├─ MongoDB: jobs + one singleton local profile document
       ├─ Rust sidecars (crates/target/release, stdin/stdout JSON)
       │    ├─ caliber-normalize      scraped jobs -> Mongo documents
       │    ├─ caliber-engine         ranking (was Python; golden-parity port)
       │    ├─ caliber-resume         resume text -> profile
       │    └─ caliber-scrape-linkedin LinkedIn guest scrape
       └─ Python subprocesses
            ├─ naukri.py              Naukri via Selenium (kept by design)
            └─ caliber_intelligence/bridge.py  PDF text extraction (pdfplumber)
```

The shared skills/roles/seniority taxonomy lives in
`caliber_intelligence/recommendation_engine/taxonomy/*.json` and is
embedded by the Rust `caliber-taxonomy` crate. Each Rust behaviour
was frozen as golden fixtures from the previous JS/Python output
before migration (`crates/*/tests/`).

Security model for a loopback app: the server binds to `127.0.0.1`
(`HOST` env), cross-origin mutations are rejected by an origin
guard, scrape/upload/mutation endpoints are rate-limited, uploads
are capped at 5 MB with server-generated names and deleted right
after analysis, subprocesses have timeouts and output caps, job
URLs must be https LinkedIn/Naukri links, and error responses stay
generic for 5xx. Do not expose this server to a network.

## Prerequisites

- Node.js 20+ and npm
- Python 3.10+ (a `.venv` in the repo root works) plus a local
  Chrome or Firefox with driver for Naukri scraping
- Rust stable (`cargo`) to build the sidecars
- MongoDB reachable at `MONGODB_URI` (local `mongod` or Atlas)

## Setup and run

```bash
git clone https://github.com/X-Xer0/Caliber.git
cd Caliber

# Backend environment (local Mongo by default; never commit .env)
cp backend/.env.example backend/.env

# JS dependencies (npm is the single package manager)
npm --prefix backend install
npm --prefix frontend install

# Python: resume extraction + Naukri scraper
python3 -m venv .venv
.venv/bin/pip install -r caliber_intelligence/requirements.txt
.venv/bin/pip install selenium beautifulsoup4 lxml requests

# Rust sidecars (required for normalize/engine/resume/LinkedIn)
cargo build --release --manifest-path crates/Cargo.toml

# Terminal 1: API on http://127.0.0.1:5000
npm --prefix backend start

# Terminal 2: UI on http://localhost:5173 (proxies /api to :5000)
npm --prefix frontend run dev
```

Open http://localhost:5173 in your browser. For a production-style
serve, run `npm --prefix frontend run build` and serve `dist/`
behind a reverse proxy that forwards `/api` to the backend (the
Vite dev proxy only exists in dev mode).

Environment notes: `HOST` defaults to `127.0.0.1`; `CALIBER_SIDECAR_DIR`
can point at prebuilt sidecar binaries; `CALIBER_PYTHON_BIN` overrides
Python resolution (repo `.venv` first, then `uv`, then `python3`);
`FIREFOX_BIN`/`GECKODRIVER_PATH`/`CHROME_BIN` configure Naukri's
browser. Scrapers are selector-fragile and may need updates when the
sites change; live LinkedIn behaviour could not be verified from the
sandbox used to build this fork (network-blocked), though parsing is
fixture-tested.

## API summary

Base: `http://127.0.0.1:5000`. All responses use
`{success, message?, data}`.

| Method + path | Purpose |
|---|---|
| `GET /health` | Liveness + database reachability |
| `GET /api/jobs` | List with filters, salary range, pagination |
| `GET /api/jobs/stats` | Totals by source, last-24h count |
| `GET /api/jobs/:id` | One job |
| `DELETE /api/jobs/old?daysOld=N` | Delete older than N days (1–365) |
| `POST /api/scrape/linkedin` | Scrape LinkedIn (`maxPages` 1–3); `async:true` for a background run |
| `POST /api/scrape/naukri` | Scrape Naukri (same options) |
| `POST /api/scrape/all` | Scrape both in parallel (same options) |
| `GET /api/scrape/status/:runId` | Poll an async run |
| `POST /api/upload` | Multipart `pdfFile` → profile + recommendations |
| `GET /api/profile/` | Local profile + completion |
| `PUT /api/profile/preferences` | Edit skills/roles/locations/prefs |
| `GET /api/profile/dashboard` | Profile, metrics, top recommendations |
| `GET /api/profile/recommendations?limit=` | Ranked recommendations |
| `GET /api/profile/saved` | Saved/applied/viewed library with timestamps |
| `POST /api/profile/interactions` | `{jobId, type, active}` save/view/apply tracking |

UI routes: `/` home, `/jobs` browse, `/jobs/:id` detail,
`/dashboard` search + recommendations, `/upload` resume,
`/saved` library, `/profile` preferences. Former sign-in URLs
(`/login`, `/signup`, `/auth`, reset pages) redirect to the
dashboard: there is nothing to sign in to.

## Tests

```bash
cargo test --manifest-path crates/Cargo.toml   # Rust goldens
npm --prefix backend test                       # Node unit tests (node:test)
.venv/bin/python -m pytest caliber_intelligence/recommendation_engine/tests/ -q
npm --prefix frontend run build
npm --prefix frontend run lint
```

## Project layout

- `backend/` — Express API (jobs, scrape orchestration, profile,
  upload, sidecar execution)
- `frontend/` — React SPA
- `crates/` — Rust workspace: `caliber-taxonomy`, `caliber-normalize`,
  `caliber-engine`, `caliber-resume`, `caliber-scrape-linkedin`
- `caliber_intelligence/` — Python PDF extraction bridge + shared
  taxonomy JSON + sample resume
- `naukri.py` — Naukri Selenium scraper (Python by design)

## Deliberate deferrals

- Full Axum backend (Rust migration Phase 5) is optional and
  deferred: the Node shell with Rust sidecars carries the value at
  far lower risk for a localhost app.
- Email alerts are out of scope under the single-user decision
  (there is no mailbox or account to alert).
- Additional job sources (Indeed, Internshala) already exist as
  enum values; real scrapers need live HTML captures to verify
  against, so none are shipped half-blind.
- Internationalization is deferred until a second locale is a real
  goal; normalization locale rules (Indian cities, LPA salaries)
  stay explicit in the Rust normalizer.

