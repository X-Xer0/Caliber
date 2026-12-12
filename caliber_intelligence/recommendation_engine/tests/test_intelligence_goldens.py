from __future__ import annotations

from recommendation_engine.api.schemas import Seniority
from recommendation_engine.profile.role_inference import RoleInference
from recommendation_engine.profile.section_parser import SectionParser
from recommendation_engine.profile.seniority_inference import SeniorityInference
from recommendation_engine.profile.skill_extractor import SkillExtractor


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
