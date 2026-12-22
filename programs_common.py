"""Shared helpers, campus image constants, and 2027 calendar timeline utilities
for the OpenGate Overseas university programs catalog.
"""

from datetime import date
import json

ITALY_HERO = "/assets/images/hero-europe-campus.jpg"
EUROPE_UNI = "/assets/images/europe-uni-campus.jpg"
GERMANY_TUM = "/assets/images/asset_17_6b6a6fa3.jpg"
CANADA_GLASS = "/assets/images/asset_05_82d4e039.jpg"
APAC_GREEN = "/assets/images/asset_02_dac159f6.jpg"

_BASE_TODAY = date.today()


def days_until(year: int, month: int, day: int) -> int:
    """Return non-negative days from today to a target application deadline."""
    delta = (date(year, month, day) - _BASE_TODAY).days
    if delta < 0:
        # Roll forward one year if a fixed calendar window has passed.
        delta = (date(year + 1, month, day) - _BASE_TODAY).days
    return max(1, delta)


def _p(
    pid,
    university,
    department,
    degree_title,
    country,
    city,
    degree_level,
    field,
    intake,
    intake_label,
    tuition_display,
    tuition_usd,
    living_cost_usd,
    qs_rank,
    rank_badge,
    highlight_badge,
    highlight_tone,
    work_right,
    work_years,
    test_policy,
    deadline_label,
    deadline_days,
    min_gpa,
    min_ielts,
    tags,
    feature_badges,
    image_path,
    curriculum_summary,
    scholarship_note,
    acceptance_tier,
):
    return (
        pid,
        university,
        department,
        degree_title,
        country,
        city,
        degree_level,
        field,
        intake,
        intake_label,
        tuition_display,
        tuition_usd,
        living_cost_usd,
        qs_rank,
        rank_badge,
        highlight_badge,
        highlight_tone,
        work_right,
        work_years,
        test_policy,
        deadline_label,
        deadline_days,
        min_gpa,
        min_ielts,
        json.dumps(tags),
        json.dumps(feature_badges),
        image_path,
        curriculum_summary,
        scholarship_note,
        acceptance_tier,
    )
