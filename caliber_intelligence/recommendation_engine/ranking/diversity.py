from __future__ import annotations

from collections import defaultdict

from recommendation_engine.api.schemas import RecommendationItem


class DiversityReranker:
    def rerank(self, items: list[RecommendationItem], top_k: int) -> list[RecommendationItem]:
        company_counts = defaultdict(int)
        title_counts = defaultdict(int)
        selected: list[RecommendationItem] = []
        skipped: list[RecommendationItem] = []

        for item in items:
            if len(selected) >= top_k:
                break
            company_key = item.job.company.lower()
            title_key = item.job.title.lower()
            if company_counts[company_key] >= 2 or title_counts[title_key] >= 3:
                skipped.append(item)
                continue
            selected.append(item)
            company_counts[company_key] += 1
            title_counts[title_key] += 1

        # Caps are a preference, not a starvation rule: when no diverse
        # alternatives remain, fill the remaining slots in score order.
        for item in skipped:
            if len(selected) >= top_k:
                break
            selected.append(item)

        return selected
