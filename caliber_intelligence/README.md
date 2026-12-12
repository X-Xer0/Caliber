# Caliber Intelligence Engine

A production-oriented starter package for the **resume intelligence** and **job recommendation** layer of Caliber.

## What is included
- PDF resume text extraction with section-aware parsing
- Skill extraction and role inference
- Structured user profile builder
- Candidate generation from normalized jobs
- Feature engineering for ranking
- Weighted scoring and diversity reranking
- Recommendation explanations
- Example taxonomy files and sample payloads

## Integration (canonical: stdin/stdout bridge)
Node spawns this package per request; there is no HTTP service.
`api/schemas.py` is retained only as the wire-schema reference imported
by the bridge. The former unauthenticated FastAPI app was retired.

1. Backend receives an uploaded PDF, analyzes it transiently, and deletes it.
2. `bridge.py analyze_resume` parses the resume and returns profile suggestions.
3. The main backend stores the profile in the single local profile document.
4. `bridge.py recommend` receives a user profile and active jobs.
5. The engine returns ranked recommendations with reasons.

Bridge contract: `python bridge.py <analyze_resume|recommend>`, payload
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
echo '{"user_profile":{...},"jobs":[...],"top_k":8}' | python bridge.py recommend
```

## Run tests
```bash
pytest -q
```

## Main modules
- `profile/`: resume extraction, section parsing, skill extraction, inference
- `candidates/`: candidate generation and hard filters
- `features/`: per-user-per-job feature computation
- `ranking/`: weighted scorer, dedup, diversity, explanations
- `api/`: request/response schemas (wire reference for the bridge)

## Important notes
- This is a strong v1 architecture, not the final state.
- Start with rule-based + taxonomy-driven ranking.
- Add embeddings and learning-to-rank after you have real usage data.
