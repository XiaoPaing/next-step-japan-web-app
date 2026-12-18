"""Favorites (HLD M4, flow F3 step 1).

A student can favorite a school, major, scholarship or open campus event. Only
published things can be favorited. When something is unpublished later, the
favorite stays (the student didn't remove it), but its details come back empty,
so My page can show "no longer available".

The daily reminder job (step 2.4) reads the same table.
"""

from datetime import date, datetime

import sqlalchemy as sa
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import joinedload

from app.admission_years import shown
from app.catalog import published
from app.errors import APIError
from app.extensions import db
from app.models import Admission, Favorite, Major, OpenCampusEvent, Scholarship, School, User
from app.models.enums import FavoriteTarget, PublishStatus
from app.timeutil import now_utc, today_jst

MAX_FAVORITES = 500  # per user; far more than anyone needs, but stops abuse

MODELS = {
    FavoriteTarget.SCHOOL: School,
    FavoriteTarget.MAJOR: Major,
    FavoriteTarget.SCHOLARSHIP: Scholarship,
    FavoriteTarget.EVENT: OpenCampusEvent,
}


def _is_public(obj) -> bool:
    """Published, and for majors and events: their school is published too."""
    if obj is None or obj.status != PublishStatus.PUBLISHED:
        return False
    school = getattr(obj, "school", None) if not isinstance(obj, School | Scholarship) else None
    return school is None or school.status == PublishStatus.PUBLISHED


def add(user: User, target_type: FavoriteTarget, target_id: int) -> tuple[Favorite, bool]:
    """Favorite something. Returns (favorite, created); adding twice is not an error."""
    existing = _find(user, target_type, target_id)
    if existing:
        return existing, False
    if not _is_public(db.session.get(MODELS[target_type], target_id)):
        raise APIError(404, "not_found", "Nothing to favorite with this id.")
    count = db.session.scalar(sa.select(sa.func.count()).where(Favorite.user_id == user.id))
    if count >= MAX_FAVORITES:
        raise APIError(409, "too_many_favorites", f"You can keep up to {MAX_FAVORITES} favorites.")

    favorite = Favorite(user_id=user.id, target_type=target_type, target_id=target_id)
    db.session.add(favorite)
    try:
        db.session.commit()
    except IntegrityError:
        # Two clicks at the same moment: the other request saved it first.
        db.session.rollback()
        return _find(user, target_type, target_id), False
    return favorite, True


def remove(user: User, favorite_id: int) -> None:
    favorite = db.session.get(Favorite, favorite_id)
    if favorite is None or favorite.user_id != user.id:  # someone else's: same as missing
        raise APIError(404, "not_found", "Favorite not found.")
    db.session.delete(favorite)
    db.session.commit()


def _find(user: User, target_type, target_id) -> Favorite | None:
    return db.session.scalar(
        sa.select(Favorite).where(
            Favorite.user_id == user.id,
            Favorite.target_type == target_type,
            Favorite.target_id == target_id,
        )
    )


def my_favorites(user: User, target_type: FavoriteTarget | None = None) -> list[Favorite]:
    query = sa.select(Favorite).where(Favorite.user_id == user.id)
    if target_type:
        query = query.where(Favorite.target_type == target_type)
    return list(db.session.scalars(query.order_by(Favorite.created_at.desc(), Favorite.id.desc())))


# ---------- Details for My page ----------


def with_details(favorites: list[Favorite]) -> list[dict]:
    """Each favorite + a short summary of what it points to (None when no longer public).

    A few queries per type (not one per favorite), so a long list stays fast.
    """
    ids: dict[FavoriteTarget, list[int]] = {t: [] for t in FavoriteTarget}
    for f in favorites:
        ids[f.target_type].append(f.target_id)

    summaries = {
        FavoriteTarget.SCHOOL: _schools(ids[FavoriteTarget.SCHOOL]),
        FavoriteTarget.MAJOR: _majors(ids[FavoriteTarget.MAJOR]),
        FavoriteTarget.SCHOLARSHIP: _scholarships(ids[FavoriteTarget.SCHOLARSHIP]),
        FavoriteTarget.EVENT: _events(ids[FavoriteTarget.EVENT]),
    }
    return [
        {
            "id": f.id,
            "target_type": f.target_type,
            "target_id": f.target_id,
            "created_at": f.created_at,
            "item": summaries[f.target_type].get(f.target_id),
        }
        for f in favorites
    ]


def _school_ref(school: School) -> dict:
    return {
        "id": school.id,
        "slug": school.slug,
        "type": school.type,
        "name_ja": school.name_ja,
        "name_en": school.name_en,
        "prefecture": school.prefecture,
    }


def _next_deadlines(group_by, where) -> dict[int, date]:
    """Next application deadline (today or later) of published routes, per school or major."""
    rows = db.session.execute(
        sa.select(group_by, sa.func.min(Admission.application_end))
        .join(Major, Major.id == Admission.major_id)
        .where(
            where,
            published(Admission),
            published(Major),
            shown(),
            Admission.application_end >= today_jst(),
        )
        .group_by(group_by)
    )
    return dict(rows.all())


def _schools(ids: list[int]) -> dict[int, dict]:
    if not ids:
        return {}
    schools = db.session.scalars(sa.select(School).where(School.id.in_(ids), published(School)))
    open_campus: dict[int, datetime] = dict(
        db.session.execute(
            sa.select(OpenCampusEvent.school_id, sa.func.min(OpenCampusEvent.start_at))
            .where(
                OpenCampusEvent.school_id.in_(ids),
                published(OpenCampusEvent),
                OpenCampusEvent.start_at >= now_utc(),
            )
            .group_by(OpenCampusEvent.school_id)
        ).all()
    )
    deadlines = _next_deadlines(Major.school_id, Major.school_id.in_(ids))
    return {
        s.id: {
            "name_ja": s.name_ja,
            "name_en": s.name_en,
            "school": _school_ref(s),
            "city_ja": s.city_ja,
            "city_en": s.city_en,
            "next_open_campus": open_campus.get(s.id),
            "next_deadline": deadlines.get(s.id),
        }
        for s in schools
    }


def _majors(ids: list[int]) -> dict[int, dict]:
    if not ids:
        return {}
    majors = db.session.scalars(
        sa.select(Major)
        .join(School, School.id == Major.school_id)
        .where(Major.id.in_(ids), published(Major), published(School))
        .options(joinedload(Major.school))
    )
    deadlines = _next_deadlines(Major.id, Major.id.in_(ids))
    return {
        m.id: {
            "name_ja": m.name_ja,
            "name_en": m.name_en,
            "school": _school_ref(m.school),
            "next_deadline": deadlines.get(m.id),
        }
        for m in majors
    }


def _scholarships(ids: list[int]) -> dict[int, dict]:
    if not ids:
        return {}
    today = today_jst()
    scholarships = db.session.scalars(
        sa.select(Scholarship).where(Scholarship.id.in_(ids), published(Scholarship))
    )
    return {
        s.id: {
            "name_ja": s.name_ja,
            "name_en": s.name_en,
            "slug": s.slug,
            "provider_ja": s.provider_ja,
            "provider_en": s.provider_en,
            "provider_type": s.provider_type,
            "amount_type": s.amount_type,
            "amount": s.amount,
            "reduction_rate": s.reduction_rate,
            "next_deadline": s.application_end
            if s.application_end and s.application_end >= today
            else None,
        }
        for s in scholarships
    }


def _events(ids: list[int]) -> dict[int, dict]:
    if not ids:
        return {}
    events = db.session.scalars(
        sa.select(OpenCampusEvent)
        .join(School, School.id == OpenCampusEvent.school_id)
        .where(OpenCampusEvent.id.in_(ids), published(OpenCampusEvent), published(School))
        .options(joinedload(OpenCampusEvent.school))
    )
    return {
        e.id: {
            "name_ja": e.title_ja,
            "name_en": e.title_en,
            "school": _school_ref(e.school),
            "start_at": e.start_at,
            "end_at": e.end_at,
            "is_online": e.is_online,
        }
        for e in events
    }
