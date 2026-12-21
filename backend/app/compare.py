"""Compare up to 3 schools or majors (HLD M3, flow F2 steps 4–5).

Two parts:
- The student's saved selection (compare_lists table, one list per type), so the
  "Compare 2 / 3" tray is the same on every device.
- The comparison itself: the same rows for every item. A value that is unknown
  is None, and the page shows "No data".

Only published things are compared. Something unpublished after it was picked
is simply left out (and reported in "missing").
"""

import sqlalchemy as sa
from sqlalchemy.orm import joinedload

from app.admission_years import shown
from app.catalog import published
from app.catalog.schools import _search_query
from app.errors import APIError
from app.extensions import db
from app.models import Admission, CompareList, Major, OpenCampusEvent, School, User
from app.models.activity import COMPARE_MAX_ITEMS
from app.models.enums import CompareTarget
from app.timeutil import now_utc, today_jst

# ---------- The saved selection ----------


def my_lists(user: User) -> dict[str, list[int]]:
    lists = {t.value: [] for t in CompareTarget}
    for row in db.session.scalars(sa.select(CompareList).where(CompareList.user_id == user.id)):
        lists[row.target_type] = list(row.target_ids)
    return lists


def save_list(user: User, target_type: CompareTarget, ids: list[int]) -> list[int]:
    ids = list(dict.fromkeys(ids))  # drop repeats, keep the order
    if len(ids) > COMPARE_MAX_ITEMS:
        raise APIError(422, "compare_full", f"You can compare up to {COMPARE_MAX_ITEMS} at a time.")
    found = {item["id"] for item in _items(target_type, ids)}
    if missing := [i for i in ids if i not in found]:
        raise APIError(404, "not_found", "Nothing to compare with this id.", {"ids": missing})

    row = db.session.get(CompareList, (user.id, target_type))
    if row is None:
        row = CompareList(user_id=user.id, target_type=target_type)
        db.session.add(row)
    row.target_ids = ids
    db.session.commit()
    return ids


# ---------- The comparison ----------


def compare(target_type: CompareTarget, ids: list[int]) -> dict:
    if len(ids) > COMPARE_MAX_ITEMS:
        raise APIError(422, "compare_full", f"You can compare up to {COMPARE_MAX_ITEMS} at a time.")
    ids = list(dict.fromkeys(ids))
    items = _items(target_type, ids)
    found = {item["id"] for item in items}
    return {"type": target_type, "items": items, "missing": [i for i in ids if i not in found]}


def _items(target_type: CompareTarget, ids: list[int]) -> list[dict]:
    if not ids:
        return []
    by_id = (_schools if target_type == CompareTarget.SCHOOL else _majors)(ids)
    return [by_id[i] for i in ids if i in by_id]  # in the order the student picked


def _next_events(school_ids: set[int]) -> dict[int, dict]:
    """The next published open campus of each school: {school_id: {start_at, is_online}}."""
    events = db.session.scalars(
        sa.select(OpenCampusEvent)
        .where(
            OpenCampusEvent.school_id.in_(school_ids),
            published(OpenCampusEvent),
            OpenCampusEvent.start_at >= now_utc(),
        )
        .order_by(OpenCampusEvent.start_at)
    )
    result: dict[int, dict] = {}
    for e in events:
        result.setdefault(e.school_id, {"start_at": e.start_at, "is_online": e.is_online})
    return result


def _school_info(school: School) -> dict:
    return {
        "id": school.id,
        "slug": school.slug,
        "type": school.type,
        "name_ja": school.name_ja,
        "name_en": school.name_en,
        "prefecture": school.prefecture,
        "city_ja": school.city_ja,
        "city_en": school.city_en,
        "ownership": school.ownership,
        "emblem_url": school.emblem_url,
    }


def _eju(required: list[bool]) -> str | None:
    """All routes need the EJU -> "required"; none -> "not_required"; a mix -> "some"."""
    if not required:
        return None
    if all(required):
        return "required"
    return "not_required" if not any(required) else "some"


def _schools(ids: list[int]) -> dict[int, dict]:
    schools = {
        s.id: s
        for s in db.session.scalars(sa.select(School).where(School.id.in_(ids), published(School)))
    }
    if not schools:
        return {}
    # The numbers on the search card (lowest tuition, next deadline, easiest JLPT ...)
    cards = {
        row["id"]: row
        for row in db.session.execute(
            _search_query({"sort": "name"}).where(School.id.in_(schools))
        ).mappings()
    }
    routes = db.session.execute(
        sa.select(
            Major.school_id,
            Admission.exam_types,
            # Ticked "EJU required" on the major counts for all its routes
            sa.or_(Admission.eju_required, Major.eju_required).label("eju_required"),
        )
        .join(Admission, Admission.major_id == Major.id)
        .where(Major.school_id.in_(schools), published(Major), published(Admission), shown())
    ).all()
    events = _next_events(set(schools))

    result = {}
    for school_id, school in schools.items():
        card = cards[school_id]
        mine = [r for r in routes if r.school_id == school_id]
        result[school_id] = {
            "id": school_id,
            "name_ja": school.name_ja,
            "name_en": school.name_en,
            "school": _school_info(school),
            "tuition": card["tuition_min"],
            "entrance_fee": None,
            "majors_count": card["majors_count"],
            "exam_types": sorted({t for r in mine for t in r.exam_types}),
            "jlpt_easiest": card["jlpt_easiest"],
            "eju": "required" if school.eju_required else _eju([r.eju_required for r in mine]),
            "next_deadline": card["next_deadline"],
            "next_open_campus": events.get(school_id),
            "has_english_program": school.has_english_program,
            "has_dormitory": school.has_dormitory,
            "last_verified_at": school.last_verified_at,
        }
    return result


def _majors(ids: list[int]) -> dict[int, dict]:
    majors = {
        m.id: m
        for m in db.session.scalars(
            sa.select(Major)
            .join(School, School.id == Major.school_id)
            .where(Major.id.in_(ids), published(Major), published(School))
            .options(joinedload(Major.school))
        )
    }
    if not majors:
        return {}
    routes = db.session.scalars(
        sa.select(Admission).where(Admission.major_id.in_(majors), published(Admission), shown())
    ).all()
    events = _next_events({m.school_id for m in majors.values()})
    today = today_jst()

    result = {}
    for major_id, m in majors.items():
        mine = [r for r in routes if r.major_id == major_id]
        levels = [r.jlpt_min_level for r in mine if r.jlpt_min_level]
        deadlines = [
            r.application_end for r in mine if r.application_end and r.application_end >= today
        ]
        result[major_id] = {
            "id": major_id,
            "name_ja": m.name_ja,
            "name_en": m.name_en,
            "school": _school_info(m.school),
            "tuition": m.tuition_yearly,
            "entrance_fee": m.entrance_fee,
            "capacity": m.capacity,
            "capacity_whole_faculty": m.capacity_whole_faculty,
            "intl_quota": m.intl_quota,
            "intl_quota_few": m.intl_quota_few,
            "intl_quota_whole_faculty": m.intl_quota_whole_faculty,
            "exam_types": sorted({t for r in mine for t in r.exam_types}),
            # N1 = 1 is the hardest, so the easiest level any route accepts is the largest number.
            "jlpt_easiest": max(levels) if levels else None,
            "eju": "required"
            if m.eju_required or m.school.eju_required
            else _eju([r.eju_required for r in mine]),
            "next_deadline": min(deadlines) if deadlines else None,
            "next_open_campus": events.get(m.school_id),
            "last_verified_at": m.last_verified_at,
        }
    return result
