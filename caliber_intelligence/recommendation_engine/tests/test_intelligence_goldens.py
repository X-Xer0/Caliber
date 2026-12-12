from __future__ import annotations

from datetime import datetime, timedelta, timezone

from recommendation_engine.api.schemas import (
    EmploymentType,
    FeatureVector,
    Job,
    RecommendationExplanation,
    RecommendationItem,
    RemoteType,
    Seniority,
    UserProfile,
)
from recommendation_engine.candidates.filters import HardFilter
from recommendation_engine.features.freshness_features import FreshnessFeatures
from recommendation_engine.profile.role_inference import RoleInference
from recommendation_engine.profile.section_parser import SectionParser
from recommendation_engine.profile.seniority_inference import SeniorityInference
from recommendation_engine.profile.skill_extractor import SkillExtractor
from recommendation_engine.ranking.diversity import DiversityReranker


# --- Seniority: word boundaries, level priority, unknown fallback ---


def test_seniority_international_is_not_internship() -> None:
    result = SeniorityInference().infer({"summary": "International sales manager opening"})
    assert result == Seniority.unknown


def test_seniority_senior_wins_over_years_mid_keyword() -> None:
    result = SeniorityInference().infer(
        {"experience": "Senior engineer with 2+ years of experience"}
    )
    assert result == Seniority.senior


def test_seniority_junior_keyword() -> None:
    result = SeniorityInference().infer({"summary": "Junior developer wanted"})
    assert result == Seniority.junior


def test_seniority_no_signal_is_unknown() -> None:
    result = SeniorityInference().infer({"summary": "assistant needed soon"})
    assert result == Seniority.unknown


def test_seniority_real_internship_still_detected() -> None:
    result = SeniorityInference().infer({"summary": "Software engineering intern role"})
    assert result == Seniority.internship


# --- Section parser: suffix/punctuation headings ---


def test_section_parser_recognises_suffixed_headings() -> None:
    text = (
        "WORK EXPERIENCE (2020-2023)\nBuilt APIs\n"
        "Technical Skills:\nPython, React\n"
    )
    sections = SectionParser().parse(text)
    assert "Built APIs" in sections.get("experience", "")
    assert "Python" in sections.get("skills", "")


def test_section_parser_exact_headings_unchanged() -> None:
    text = "EXPERIENCE\nBuilt APIs\nSKILLS\nPython\n"
    sections = SectionParser().parse(text)
    assert sections["experience"] == "Built APIs"
    assert sections["skills"] == "Python"


# --- Role inference: blank resumes carry no confident default ---


def test_role_inference_blank_resume_has_no_roles() -> None:
    assert RoleInference().infer({}, []) == []
    assert RoleInference().infer({"summary": "   "}, []) == []


def test_role_inference_skill_bonus_preserved() -> None:
    roles = RoleInference().infer({"skills": "Python React"}, ["Python", "React"])
    assert any(role.role == "Frontend Developer" for role in roles)


# --- Skill extraction beside role inference ---


def test_skill_extractor_collects_across_sections() -> None:
    skills = SkillExtractor().extract(
        {"skills": "Python", "projects": "React", "experience": "SQL"}
    )
    assert skills == ["Python", "React", "SQL"]


# --- Freshness: future dates are data errors, not max freshness ---


def test_freshness_future_date_scores_like_missing() -> None:
    job = Job(
        job_id="future-1",
        title="Engineer",
        company="Example",
        posted_at=datetime.now(timezone.utc) + timedelta(days=2),
    )
    assert FreshnessFeatures().compute(job) == 0.3


def test_freshness_recent_job_scores_high() -> None:
    job = Job(
        job_id="recent-1",
        title="Engineer",
        company="Example",
        posted_at=datetime.now(timezone.utc) - timedelta(hours=6),
    )
    assert FreshnessFeatures().compute(job) == 1.0


# --- Diversity: fill remaining slots instead of starving top_k ---


def _item(job_id: str, company: str, title: str, score: float) -> RecommendationItem:
    return RecommendationItem(
        job=Job(job_id=job_id, title=title, company=company),
        score=score,
        features=FeatureVector(
            role_score=0.0,
            skill_score=0.0,
            experience_score=0.0,
            location_score=0.0,
            remote_score=0.0,
            freshness_score=0.0,
            behavior_score=0.0,
            source_quality_score=0.0,
        ),
        explanation=RecommendationExplanation(reasons=[]),
    )


def test_diversity_fills_top_k_from_skipped_items() -> None:
    items = [
        _item("a1", "Acme", "Engineer One", 0.9),
        _item("a2", "Acme", "Engineer Two", 0.8),
        _item("a3", "Acme", "Engineer Three", 0.7),
    ]
    result = DiversityReranker().rerank(items, top_k=3)
    assert [item.job.job_id for item in result] == ["a1", "a2", "a3"]


def test_diversity_caps_apply_when_alternatives_exist() -> None:
    items = [
        _item("a1", "Acme", "Engineer One", 0.9),
        _item("a2", "Acme", "Engineer Two", 0.8),
        _item("a3", "Acme", "Engineer Three", 0.7),
        _item("b1", "Beta", "Engineer Four", 0.6),
    ]
    result = DiversityReranker().rerank(items, top_k=3)
    assert [item.job.job_id for item in result] == ["a1", "a2", "b1"]


# --- Hard filters: pinned table ---


def _user(**overrides) -> UserProfile:
    base = {"user_id": "local"}
    base.update(overrides)
    return UserProfile(**base)


def _job(**overrides) -> Job:
    base = {"job_id": "j1", "title": "Engineer", "company": "Acme"}
    base.update(overrides)
    return Job(**base)


def test_hard_filter_drops_inactive_jobs() -> None:
    assert HardFilter().passes(_user(), _job(is_active=False)) is False


def test_hard_filter_entry_user_excludes_senior_jobs() -> None:
    user = _user(seniority=Seniority.entry)
    assert HardFilter().passes(user, _job(seniority=Seniority.senior)) is False
    assert HardFilter().passes(user, _job(seniority=Seniority.entry)) is True


def test_hard_filter_unknown_remote_and_family_pass() -> None:
    user = _user(
        remote_preferences=[RemoteType.remote],
        preferred_role_families=["Backend"],
    )
    job = _job(remote_type=RemoteType.unknown, role_family="Unknown")
    assert HardFilter().passes(user, job) is True


def test_hard_filter_employment_mismatch_drops() -> None:
    user = _user(employment_types=[EmploymentType.full_time])
    job = _job(employment_type=EmploymentType.internship)
    assert HardFilter().passes(user, job) is False
