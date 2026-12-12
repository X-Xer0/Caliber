# Caliber Intelligence Engine

A production-oriented starter package for the **resume intelligence** and **job recommendation** layer of Caliber.

## What is included
- PDF resume text extraction with pdfplumber (this package's only job now)
- Shared taxonomy JSON files (embedded by the Rust crates; read by Node
  for preference family lookups)
- A sample resume text

All text logic (sections, skills, roles, seniority) lives in the Rust
`caliber-resume` sidecar, scoring in `caliber-engine`, and job
normalization in `caliber-normalize` (see `../crates/`).

## Integration (canonical: stdin/stdout bridge)
Node spawns this package per request; there is no HTTP service.

1. Backend receives an uploaded PDF, analyzes it transiently, and deletes it.
2. `bridge.py analyze_resume` extracts text, delegates to the Rust
   resume sidecar, and returns profile suggestions.
3. The main backend stores the profile in the single local profile document.
4. The Rust engine sidecar receives a user profile and active jobs.
5. The engine returns ranked recommendations with reasons.

Bridge contract: `python bridge.py <analyze_resume>`, payload
JSON on stdin, single JSON value on stdout. Request-shape failures exit
with code 2 and `{"error": ..., "kind": "validation"|"internal"}` on
stdout; diagnostics go to stderr.

## Install
```bash
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

## Run the bridge
```bash
echo '{"user_id":"local","file_path":"/path/to/resume.pdf"}' | python bridge.py analyze_resume
```

## Run tests
```bash
pytest -q
```

## Main modules
- `bridge.py`: stdin/stdout entry (extraction + Rust sidecar delegation)
- `recommendation_engine/profile/extractor.py`: pdfplumber extraction with caps
- `recommendation_engine/taxonomy/*.json`: shared taxonomy data files

## Important notes
- This is a strong v1 architecture, not the final state.
- Start with rule-based + taxonomy-driven ranking.
- Add embeddings and learning-to-rank after you have real usage data.
