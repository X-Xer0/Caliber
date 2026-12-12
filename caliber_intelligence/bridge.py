from __future__ import annotations

import json
import os
import subprocess
import sys
from pathlib import Path
from typing import Any

from recommendation_engine.profile.extractor import ResumeTextExtractor


extractor = ResumeTextExtractor()


def _resolve_resume_sidecar() -> Path | None:
    candidates: list[Path] = []
    sidecar_dir = os.environ.get("CALIBER_SIDECAR_DIR")
    if sidecar_dir:
        candidates.append(Path(sidecar_dir) / "caliber-resume")
    repo_root = Path(__file__).resolve().parents[1]
    candidates.append(repo_root / "crates" / "target" / "release" / "caliber-resume")
    candidates.append(repo_root / "crates" / "target" / "debug" / "caliber-resume")
    for candidate in candidates:
        if candidate.is_file():
            return candidate
    return None


def _analyze_with_rust_sidecar(text: str, user_id: str) -> dict[str, Any] | None:
    binary = _resolve_resume_sidecar()
    if binary is None:
        return None
    try:
        completed = subprocess.run(
            [str(binary)],
            input=json.dumps({"user_id": user_id, "text": text}),
            capture_output=True,
            text=True,
            timeout=60,
        )
    except (OSError, subprocess.SubprocessError) as exc:
        sys.stderr.write(f"resume sidecar failed to run: {exc!r}\n")
        return None
    if completed.returncode != 0:
        sys.stderr.write(
            f"resume sidecar exit {completed.returncode}: {completed.stderr[:2000]}\n"
        )
        return None
    try:
        result = json.loads(completed.stdout)
    except ValueError as exc:
        sys.stderr.write(f"resume sidecar returned invalid JSON: {exc!r}\n")
        return None
    if not isinstance(result, dict) or "parsed_resume" not in result:
        sys.stderr.write("resume sidecar returned unexpected payload shape\n")
        return None
    return result


def read_payload() -> dict[str, Any]:
    raw = sys.stdin.read().strip()
    return json.loads(raw) if raw else {}


def write_json(payload: Any) -> None:
    if hasattr(payload, "model_dump"):
        payload = payload.model_dump(mode="json")
    print(json.dumps(payload, ensure_ascii=False))


def analyze_resume(payload: dict[str, Any]) -> dict[str, Any]:
    file_path = payload["file_path"]
    user_id = payload["user_id"]

    # Python's remaining job is PDF text extraction; all text logic
    # (sections, skills, roles, seniority) lives in the Rust sidecar.
    text = extractor.extract(file_path)
    result = _analyze_with_rust_sidecar(text, user_id)
    if result is None:
        raise RuntimeError(
            "resume sidecar unavailable; build it with: cargo build --release"
        )
    return result


def main() -> None:
    if len(sys.argv) < 2:
        raise SystemExit("Usage: python bridge.py <analyze_resume>")

    action = sys.argv[1]

    try:
        payload = read_payload()

        if action == "analyze_resume":
            write_json(analyze_resume(payload))
            return

        write_json({"error": "Unsupported action", "kind": "validation"})
        raise SystemExit(2)
    except SystemExit:
        raise
    except (KeyError, TypeError, ValueError) as exc:
        # Request-shape problems (missing keys, schema validation): clean
        # JSON on stdout, detail on stderr, no traceback to the caller.
        sys.stderr.write(f"bridge validation error: {exc!r}\n")
        write_json({"error": "Invalid request", "kind": "validation"})
        raise SystemExit(2) from exc
    except Exception as exc:  # noqa: BLE001 - bridge must stay JSON-only on stdout
        sys.stderr.write(f"bridge internal error: {exc!r}\n")
        write_json({"error": "Intelligence engine error", "kind": "internal"})
        raise SystemExit(2) from exc


if __name__ == "__main__":
    main()
