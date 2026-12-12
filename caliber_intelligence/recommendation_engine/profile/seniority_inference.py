from __future__ import annotations

import re

from recommendation_engine.api.schemas import Seniority
from recommendation_engine.taxonomy.loader import get_seniority_keywords

# Highest-signal level wins when several keywords appear (for example a
# "Senior" title that also mentions "2+ years"). Mirrors the JS
# jobNormalizationService.inferSeniority rules exactly.
LEVEL_PRIORITY = ("senior", "mid", "junior", "entry")

INTERNSHIP_RE = re.compile(r"\bintern(?:ship)?s?\b|\btraininee?s?\b")


class SeniorityInference:
    def infer(self, sections: dict[str, str]) -> Seniority:
        text = "\n".join(sections.values()).lower()

        if INTERNSHIP_RE.search(text):
            return Seniority.internship

        keywords_by_level = get_seniority_keywords()
        for level in LEVEL_PRIORITY:
            keywords = keywords_by_level.get(level, [])
            if any(
                re.search(rf"\b{re.escape(keyword.lower())}\b", text)
                for keyword in keywords
            ):
                return Seniority(level)

        years = self._extract_years(text)
        if years is not None:
            if years <= 1:
                return Seniority.entry
            if years <= 2:
                return Seniority.junior
            if years <= 5:
                return Seniority.mid
            return Seniority.senior

        return Seniority.unknown

    def _extract_years(self, text: str) -> int | None:
        match = re.search(r"(\d+)\+?\s+years", text)
        return int(match.group(1)) if match else None
