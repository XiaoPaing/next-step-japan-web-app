"""School search, school detail and major detail (HLD F2).

How the search works
--------------------
A school matches when at least ONE of its published majors matches every major
filter (field, max tuition) and has at least one published admission route that
matches every route filter (JLPT level, no EJU, exam type).

The EJU tag on a card: "EJU required" when an admin ticked "EJU required" on the
school or on every matching major, or when every matching route needs the EJU;
"No EJU" only when there is a real route without it; nothing when we don't know
(e.g. no routes entered yet). Missing data must never look like "No EJU".

The numbers on each card (lowest tuition, next deadline, ...) are worked out from
those matching majors and routes only. So with "field = IT", the card shows the
IT tuition, not the school's cheapest course.

Everything is done in a few SQL queries (not one query per school), so the
search stays fast (HLD §10: under 500 ms).
"""

import sqlalchemy as sa
from sqlalchemy.orm import aliased, joinedload

from app.admission_years import shown
from app.catalog import like_pattern, published
from app.codes import prefectures_in
from app.errors import APIError
from app.extensions import db
from app.models import Admission, Major, OpenCampusEvent, School
from app.models.enums import PublishStatus
from app.timeutil import now_utc, today_jst

# How similar a typed word must be to a word in a name (pg_trgm, 0-1).
# 0.5 finds "Minatto" -> "Minato" but not unrelated names.
NAME_SIMILARITY = 0.5

SCHOOL_COLUMNS = [
    "id",
    "slug",
    "type",
    "name_ja",
    "name_en",
    "ownership",
    "prefecture",
    "city_ja",
    "city_en",
    "has_english_program",
    "has_dormitory",
    "emblem_url",
    "last_verified_at",
    "source_url",
]


def _route_filters(args: dict, route=Admission) -> list:
    """Conditions on one admission route. `route` is Admission or a copy (alias) of it."""
    conditions = []
    if args.get("exam_type"):
        conditions.append(route.exam_types.overlap(args["exam_type"]))
    if args.get("jlpt"):
        # The route accepts the student's level: no JLPT needed, or an easier/equal
        # requirement. Levels are numbers: N1 = 1 (hardest) ... N5 = 5 (easiest).
        conditions.append(
            sa.or_(route.jlpt_min_level.is_(None), route.jlpt_min_level >= args["jlpt"])
        )
    if args.get("no_eju"):
        conditions.append(route.eju_required.is_(False))
    return conditions


def _major_filters(args: dict) -> list:
    """Conditions on one major (Major), including "has a matching route"."""
    conditions = [published(Major)]
    if args.get("field"):
        conditions.append(Major.field.in_(args["field"]))
    if args.get("tuition_max") is not None:
        conditions.append(Major.tuition_yearly <= args["tuition_max"])
    if args.get("no_eju"):
        conditions.append(Major.eju_required.is_(False))
    # A separate copy of the admissions table for this check, so SQL doesn't mix it
    # up with the admissions table used around it (in the "routes" summary).
    other_route = aliased(Admission)
    route_filters = _route_filters(args, other_route)
    if route_filters:
        conditions.append(
            sa.exists().where(
                other_route.major_id == Major.id,
                other_route.status == PublishStatus.PUBLISHED,
                shown(other_route),
                *route_filters,
            )
        )
    return conditions


def _school_filters(args: dict) -> list:
    """Conditions on the school itself (School)."""
    conditions = [published(School)]
    if args.get("type"):
        conditions.append(School.type.in_(args["type"]))
    if args.get("no_eju"):
        conditions.append(School.eju_required.is_(False))

    places = set(args.get("prefecture") or []) | set(prefectures_in(args.get("region") or []))
    if places:
        conditions.append(School.prefecture.in_(places))

    text = (args.get("q") or "").strip()
    if text:
        pattern = like_pattern(text)
        conditions.append(
            sa.or_(
                School.name_ja.ilike(pattern, escape="\\"),
                School.name_en.ilike(pattern, escape="\\"),
                # Typo-tolerant: "Minatto" still finds "Minato International University"
                sa.func.word_similarity(text, School.name_en) >= NAME_SIMILARITY,
                sa.func.word_similarity(text, School.name_ja) >= NAME_SIMILARITY,
                # A major's name also counts: "game" finds the school with Game Programming
                sa.exists().where(
                    Major.school_id == School.id,
                    published(Major),
                    sa.or_(
                        Major.name_ja.ilike(pattern, escape="\\"),
                        Major.name_en.ilike(pattern, escape="\\"),
                    ),
                ),
            )
        )
    return conditions


def _search_query(args: dict, only_school_id: int | None = None):
    today = today_jst()
    route_filters = _route_filters(args)
    major_filters = _major_filters(args)
    filters_majors = len(major_filters) > 1  # more than just "published"

    # Per school: how many majors match, and their lowest tuition.
    majors = (
        sa.select(
            Major.school_id.label("school_id"),
            sa.func.count(Major.id).label("majors_count"),
            sa.func.min(Major.tuition_yearly).label("tuition_min"),
            sa.func.bool_and(Major.eju_required).label("majors_eju"),
        )
        .where(*major_filters)
        .group_by(Major.school_id)
        .subquery("majors")
    )

    # Per school, over the matching routes: next deadline, easiest JLPT, EJU always needed?
    routes = (
        sa.select(
            Major.school_id.label("school_id"),
            sa.func.min(
                sa.case((Admission.application_end >= today, Admission.application_end))
            ).label("next_deadline"),
            sa.func.max(Admission.jlpt_min_level).label("jlpt_easiest"),
            # A route needs the EJU if it says so, or if its major is ticked
            sa.func.bool_and(sa.or_(Admission.eju_required, Major.eju_required)).label(
                "eju_required"
            ),
        )
        .join(Admission, Admission.major_id == Major.id)
        .where(*major_filters, published(Admission), shown(), *route_filters)
        .group_by(Major.school_id)
        .subquery("routes")
    )

    # Per school: the next published open campus.
    events = (
        sa.select(
            OpenCampusEvent.school_id.label("school_id"),
            sa.func.min(OpenCampusEvent.start_at).label("next_open_campus"),
        )
        .where(published(OpenCampusEvent), OpenCampusEvent.start_at >= now_utc())
        .group_by(OpenCampusEvent.school_id)
        .subquery("events")
    )

    query = sa.select(
        *[getattr(School, c) for c in SCHOOL_COLUMNS],
        sa.func.coalesce(majors.c.majors_count, 0).label("majors_count"),
        majors.c.tuition_min,
        routes.c.next_deadline,
        routes.c.jlpt_easiest,
        # True, False, or None (unknown: no badge). See the top of this file.
        sa.case(
            (School.eju_required, sa.true()),
            (majors.c.majors_eju.is_(True), sa.true()),
            else_=routes.c.eju_required,
        ).label("eju_required"),
        events.c.next_open_campus,
        sa.func.count().over().label("total"),  # total matches, in the same query
    )
    # With major filters, a school needs at least one matching major (inner join).
    # Without them, schools that have no majors yet are still listed (outer join).
    if filters_majors:
        query = query.join(majors, majors.c.school_id == School.id)
    else:
        query = query.outerjoin(majors, majors.c.school_id == School.id)
    query = query.outerjoin(routes, routes.c.school_id == School.id).outerjoin(
        events, events.c.school_id == School.id
    )

    query = query.where(*_school_filters(args))
    if only_school_id is not None:
        query = query.where(School.id == only_school_id)

    name = sa.func.coalesce(School.name_en, School.name_ja)
    order = {
        "deadline": [routes.c.next_deadline.asc().nulls_last(), name],
        "tuition": [majors.c.tuition_min.asc().nulls_last(), name],
        "name": [name],
    }[args.get("sort") or "deadline"]
    return query.order_by(*order, School.id)


def search_schools(args: dict) -> tuple[list[dict], int]:
    page, per_page = args["page"], args["per_page"]
    rows = db.session.execute(
        _search_query(args).offset((page - 1) * per_page).limit(per_page)
    ).mappings()
    items = [dict(row) for row in rows]
    if items:
        total = items[0]["total"]
    else:  # past the last page: count separately
        total = db.session.scalar(
            sa.select(sa.func.count()).select_from(_search_query(args).subquery())
        )
    return items, total


# ---------- Details ----------


def _find_school(key: str) -> School:
    condition = School.id == int(key) if key.isdigit() else School.slug == key
    # joinedload: fetch the campuses and scholarships in the SAME query (one trip to
    # the database instead of three).
    school = (
        db.session.execute(
            sa.select(School)
            .where(condition, published(School))
            .options(joinedload(School.campuses), joinedload(School.scholarships))
        )
        .unique()
        .scalar_one_or_none()
    )
    if school is None:
        raise APIError(404, "not_found", "School not found.")
    return school


def published_majors(school_id: int) -> list[Major]:
    return list(
        db.session.scalars(
            sa.select(Major)
            .where(Major.school_id == school_id, published(Major))
            .options(joinedload(Major.campus))
            .order_by(Major.faculty_en.nulls_last(), Major.name_en.nulls_last(), Major.id)
        )
    )


def school_detail(key: str) -> dict:
    school = _find_school(key)
    card = dict(
        db.session.execute(_search_query({"sort": "name"}, only_school_id=school.id))
        .mappings()
        .one()
    )
    events = db.session.scalars(
        sa.select(OpenCampusEvent)
        .where(
            OpenCampusEvent.school_id == school.id,
            published(OpenCampusEvent),
            OpenCampusEvent.start_at >= now_utc(),
        )
        .order_by(OpenCampusEvent.start_at)
        .limit(5)
    ).all()
    scholarships = [s for s in school.scholarships if s.status == PublishStatus.PUBLISHED]
    scholarships.sort(key=lambda s: (s.application_end is None, s.application_end))
    return {
        **card,
        "website": school.website,
        "intl_student_page": school.intl_student_page,
        "description_ja": school.description_ja,
        "description_en": school.description_en,
        "photo_url": school.photo_url,
        "photo_credit": school.photo_credit,
        "campuses": school.campuses,
        "majors": published_majors(school.id),
        "upcoming_events": events,
        "scholarships": scholarships,
    }


def school_majors(key: str) -> list[Major]:
    return published_majors(_find_school(key).id)


def major_detail(major_id: int) -> dict:
    major = db.session.scalar(
        sa.select(Major)
        .join(School, School.id == Major.school_id)
        .where(Major.id == major_id, published(Major), published(School))
        .options(joinedload(Major.campus), joinedload(Major.school))
    )
    if major is None:
        raise APIError(404, "not_found", "Major not found.")
    admissions = db.session.scalars(
        sa.select(Admission)
        .where(Admission.major_id == major.id, published(Admission), shown())
        .order_by(Admission.year.desc(), Admission.application_start.nulls_last(), Admission.id)
    ).all()
    return {
        **_as_dict(major),
        "eju_required": major.eju_required or major.school.eju_required,
        "campus": major.campus,
        "school": major.school,
        "admissions": admissions,
    }


def _as_dict(obj) -> dict:
    return {c.key: getattr(obj, c.key) for c in sa.inspect(obj).mapper.column_attrs}
