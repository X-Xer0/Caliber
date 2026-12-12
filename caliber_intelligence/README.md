# Caliber Intelligence Engine

A production-oriented starter package for the **resume intelligence** and **job recommendation** layer of Caliber.

## What is included
- PDF resume text extraction (this package; text logic moves to Rust in Phase 3)
- Skill extraction and role inference over the shared taxonomy
- Example taxonomy files and a sample resume

Recommendation scoring moved to the Rust `caliber-engine` sidecar
(`crates/caliber-engine`); candidate generation, features, and ranking
no longer live here.

## Integration (canonical: stdin/stdout bridge)
Node spawns this package per request; there is no HTTP service.
`api/schemas.py` is retained only as the wire-schema reference imported
by the bridge. The former unauthenticated FastAPI app was retired.

1. Backend receives an uploaded PDF, analyzes it transiently, and deletes it.
2. `bridge.py analyze_resume` parses the resume and returns profile suggestions.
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
- `profile/`: resume extraction, section parsing, skill extraction, inference
- `taxonomy/`: shared taxonomy loaders and text matching helpers
- `api/`: request/response schemas (wire reference for the bridge)

## Important notes
- This is a strong v1 architecture, not the final state.
- Start with rule-based + taxonomy-driven ranking.
- Add embeddings and learning-to-rank after you have real usage data.
