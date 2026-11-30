"""Allowed codes for catalog data. The frontend translates each code.

They match data/templates/README.md, so CSV files and filters use the same words.
"""

from app.prefectures import PREFECTURES

FIELDS = [
    "it",
    "business",
    "design",
    "japanese",
    "engineering",
    "law",
    "economics",
    "humanities",
    "science",
    "health",
    "tourism",
    "other",
]

DEGREES = ["bachelor", "associate", "diploma", "advanced_diploma"]

REGIONS = ["hokkaido", "tohoku", "kanto", "chubu", "kansai", "chugoku", "shikoku", "kyushu"]


def prefectures_in(regions: list[str]) -> list[str]:
    """All prefecture codes in the given regions, e.g. ["kansai"] -> ["mie", "shiga", ...]."""
    return [code for code, _en, _ja, region in PREFECTURES if region in regions]
