"""Find and remove majors that are no longer in data/real/majors.csv.

Why this exists: a CSV import only adds and updates rows, it never deletes. When a
major's code changed in the CSV (for example 文化服装学院 "fashion" became "fukusou"),
the old row stayed in the database as a duplicate.

Only schools that are in the CSV are looked at, so sample schools and other data are
never touched. A major that students use (favorites, compare lists, comments, data
reports) is never removed: it is listed so an admin can decide (e.g. Unpublish it).
"""

import csv
from dataclasses import dataclass, field
from pathlib import Path

import sqlalchemy as sa

from app.extensions import db
from app.models import (
    Admission,
    AuditLog,
    ChangeProposal,
    Comment,
    CompareList,
    DataReport,
    Favorite,
    Major,
    School,
)
from app.models.enums import ProposalStatus

DEFAULT_CSV = Path(__file__).resolve().parents[2] / "data" / "real" / "majors.csv"


@dataclass
class StaleMajor:
    major: Major
    school: School
    admissions: int
    # What students have attached, e.g. {"favorites": 2}. Empty -> safe to remove.
    in_use: dict[str, int] = field(default_factory=dict)


def csv_keys(path: Path) -> set[tuple[str, str]]:
    """(school_slug, code) of every major in the CSV."""
    with open(path, encoding="utf-8-sig", newline="") as f:
        return {(row["school_slug"], row["code"]) for row in csv.DictReader(f)}


def _count(query) -> int:
    return db.session.scalar(sa.select(sa.func.count()).select_from(query.subquery()))


def find_stale(keys: set[tuple[str, str]]) -> list[StaleMajor]:
    slugs = {slug for slug, _ in keys}
    rows = db.session.execute(
        sa.select(Major, School)
        .join(School, Major.school_id == School.id)
        .where(School.slug.in_(slugs))
        .order_by(School.slug, Major.id)
    )
    found = []
    for major, school in rows:
        if (school.slug, major.code) in keys:
            continue
        admission_ids = sa.select(Admission.id).where(Admission.major_id == major.id)
        uses = {
            "favorites": _count(
                sa.select(Favorite.id).where(
                    Favorite.target_type == "major", Favorite.target_id == major.id
                )
            ),
            "compare lists": _count(
                sa.select(CompareList.user_id).where(
                    CompareList.target_type == "major",
                    CompareList.target_ids.contains([major.id]),
                )
            ),
            "comments": _count(
                sa.select(Comment.id).where(
                    Comment.target_type == "major", Comment.target_id == major.id
                )
            ),
            "data reports": _count(
                sa.select(DataReport.id).where(
                    sa.or_(
                        sa.and_(
                            DataReport.target_type == "major", DataReport.target_id == major.id
                        ),
                        sa.and_(
                            DataReport.target_type == "admission",
                            DataReport.target_id.in_(admission_ids),
                        ),
                    )
                )
            ),
        }
        found.append(
            StaleMajor(
                major=major,
                school=school,
                admissions=_count(admission_ids),
                in_use={name: n for name, n in uses.items() if n},
            )
        )
    return found


def remove(stale: list[StaleMajor]) -> int:
    """Delete the majors nobody uses, with their admission routes and pending changes."""
    removed = 0
    for item in stale:
        if item.in_use:
            continue
        major = item.major
        admission_ids = list(
            db.session.scalars(sa.select(Admission.id).where(Admission.major_id == major.id))
        )
        db.session.execute(
            sa.delete(ChangeProposal).where(
                ChangeProposal.status == ProposalStatus.PENDING,
                sa.or_(
                    sa.and_(
                        ChangeProposal.target_table == "majors",
                        ChangeProposal.target_id == major.id,
                    ),
                    sa.and_(
                        ChangeProposal.target_table == "admissions",
                        ChangeProposal.target_id.in_(admission_ids or [-1]),
                    ),
                ),
            )
        )
        db.session.add(
            AuditLog(
                admin_id=None,
                action="major.remove_stale",
                target_table="majors",
                target_id=major.id,
                details={
                    "school": item.school.slug,
                    "code": major.code,
                    "name_ja": major.name_ja,
                    "status": major.status.value,
                    "admissions_removed": len(admission_ids),
                },
            )
        )
        db.session.execute(sa.delete(Admission).where(Admission.major_id == major.id))
        db.session.execute(sa.delete(Major).where(Major.id == major.id))
        removed += 1
    db.session.commit()
    return removed
