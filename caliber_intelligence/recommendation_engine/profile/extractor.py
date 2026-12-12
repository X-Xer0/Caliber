from __future__ import annotations

from pathlib import Path

import pdfplumber

try:
    import fitz
except ImportError:  # pragma: no cover - optional dependency
    fitz = None

# Bound parser work so hostile or huge PDFs cannot hang a request.
MAX_PAGES = 10
MAX_CHARS = 100000


class ResumeTextExtractor:
    """Extract text from PDF resumes with a primary and fallback parser."""

    def extract(self, file_path: str | Path) -> str:
        path = Path(file_path)
        if fitz is not None:
            text = self._extract_with_pymupdf(path)
            if text.strip():
                return text
        return self._extract_with_pdfplumber(path)

    def _extract_with_pymupdf(self, path: Path) -> str:
        if fitz is None:
            return ""
        chunks: list[str] = []
        with fitz.open(path) as doc:
            for page in list(doc)[:MAX_PAGES]:
                chunks.append(page.get_text("text"))
        return "\n".join(chunks).strip()[:MAX_CHARS]

    def _extract_with_pdfplumber(self, path: Path) -> str:
        chunks: list[str] = []
        with pdfplumber.open(path) as pdf:
            for page in pdf.pages[:MAX_PAGES]:
                chunks.append(page.extract_text() or "")
        return "\n".join(chunks).strip()[:MAX_CHARS]
