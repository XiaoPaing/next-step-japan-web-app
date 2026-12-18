"""Open campus calendar (HLD M5, flow F4).

Two kinds of things are on the calendar:
- open campus events (with a start time), and
- application deadlines (a whole day; from the admission routes).

"My favorites only" keeps the events and deadlines of favorited schools, plus
directly favorited events and majors. The personal .ics feed uses the same rule.
"""

import secrets
from datetime import date, datetime, timedelta

import sqlalchemy as sa
from flask import current_app
from sqlalchemy.orm import joinedload

from app import ics
from app.admission_years import oldest_shown_year, shown
from app.catalog import published
from app.errors import APIError
from app.extensions import db
from app.models import Admission, Favorite, Major, OpenCampusEvent, School, User
from app.models.enums import FavoriteTarget, Lang
from app.timeutil import JST, today_jst

MAX_DAYS = 100  # one request covers at most this many days (a month view needs ~42)
FEED_PAST = timedelta(days=30)  # the personal feed keeps a month of past items
FEED_FUTURE = timedelta(days=365)


def _favorite_ids(user: User) -> dict[FavoriteTarget, set[int]]:
    ids: dict[FavoriteTarget, set[int]] = {t: set() for t in FavoriteTarget}
    for target_type, target_id in db.session.execute(
        sa.select(Favorite.target_type, Favorite.target_id).where(Favorite.user_id == user.id)
    ):
        ids[target_type].add(target_id)
    return ids


def check_range(start: date, end: date) -> None:
    if end < start:
        raise APIError(422, "validation_error", "'to' must be on or after 'from'.")
    if (end - start).days >= MAX_DAYS:
        raise APIError(422, "validation_error", f"Ask for at most {MAX_DAYS} days at a time.")


def events_between(start: date, end: date, user: User | None = None) -> list[OpenCampusEvent]:
    """Published events from `start` to `end` (both included, Japan dates)."""
    query = (
        sa.select(OpenCampusEvent)
        .join(School, School.id == OpenCampusEvent.school_id)
        .where(
            published(OpenCampusEvent),
            published(School),
            OpenCampusEvent.start_at >= datetime.combine(start, datetime.min.time(), JST),
            OpenCampusEvent.start_at
            < datetime.combine(end + timedelta(days=1), datetime.min.time(), JST),
        )
        .options(joinedload(OpenCampusEvent.school), joinedload(OpenCampusEvent.campus))
        .order_by(OpenCampusEvent.start_at, OpenCampusEvent.id)
    )
    if user is not None:
        fav = _favorite_ids(user)
        query = query.where(
            sa.or_(
                OpenCampusEvent.school_id.in_(fav[FavoriteTarget.SCHOOL]),
                OpenCampusEvent.id.in_(fav[FavoriteTarget.EVENT]),
            )
        )
    return list(db.session.scalars(query))


def deadlines_between(start: date, end: date, user: User | None = None) -> list[Admission]:
    """Published admission routes whose application deadline is in the range."""
    query = (
        sa.select(Admission)
        .join(Major, Major.id == Admission.major_id)
        .join(School, School.id == Major.school_id)
        .where(
            published(Admission),
            shown(),
            published(Major),
            published(School),
            Admission.application_end.between(start, end),
        )
        .options(joinedload(Admission.major).joinedload(Major.school))
        .order_by(Admission.application_end, Admission.id)
    )
    if user is not None:
        fav = _favorite_ids(user)
        query = query.where(
            sa.or_(
                Major.school_id.in_(fav[FavoriteTarget.SCHOOL]),
                Major.id.in_(fav[FavoriteTarget.MAJOR]),
            )
        )
    return list(db.session.scalars(query))


# ---------- .ics ----------


def _text(ja: str | None, en: str | None, lang: str) -> str:
    """The user's language, or the other one when it's missing."""
    return (en or ja or "") if lang == Lang.EN else (ja or en or "")


def _site(path: str) -> str:
    return current_app.config["FRONTEND_ORIGIN"].rstrip("/") + path


def ics_event(event: OpenCampusEvent, lang: str) -> ics.IcsEvent:
    school = _text(event.school.name_ja, event.school.name_en, lang)
    online = "Online" if lang == Lang.EN else "オンライン"
    place = online if event.is_online else _text(event.place_ja, event.place_en, lang)
    note = (
        "Always confirm on the school's official site."
        if lang == Lang.EN
        else "必ず学校の公式サイトで確認してください。"
    )
    details = [school, event.reservation_url or event.school.website or "", note]
    return ics.IcsEvent(
        uid=f"event-{event.id}@nxtstep",
        summary=f"{school}: {_text(event.title_ja, event.title_en, lang)}",
        start=event.start_at,
        end=event.end_at,
        location=place or None,
        description="\n".join(line for line in details if line),
        url=_site(f"/schools/{event.school.slug}"),
    )


def ics_deadline(admission: Admission, lang: str) -> ics.IcsEvent:
    major, school = admission.major, admission.major.school
    label = "Application deadline" if lang == Lang.EN else "出願締め切り"
    school_name = _text(school.name_ja, school.name_en, lang)
    name = f"{school_name} · {_text(major.name_ja, major.name_en, lang)}"
    route = _text(admission.name_ja, admission.name_en, lang)
    return ics.IcsEvent(
        uid=f"deadline-{admission.id}@nxtstep",
        summary=f"{label}: {name}",
        start=admission.application_end,
        description="\n".join(line for line in [route, admission.source_url or ""] if line) or None,
        url=_site(f"/schools/{school.slug}?major={major.id}"),
    )


def find_event(event_id: int) -> OpenCampusEvent:
    event = db.session.get(OpenCampusEvent, event_id)
    if event is None or event.status != "published" or event.school.status != "published":
        raise APIError(404, "not_found", "Event not found.")
    return event


def find_deadline(admission_id: int) -> Admission:
    admission = db.session.get(Admission, admission_id)
    if (
        admission is None
        or admission.application_end is None
        or admission.status != "published"
        or admission.year < oldest_shown_year()
        or admission.major.status != "published"
        or admission.major.school.status != "published"
    ):
        raise APIError(404, "not_found", "Deadline not found.")
    return admission


# ---------- Personal feed ----------


def feed_token(user: User, reset: bool = False) -> str:
    """The secret part of the user's feed address. Made on first use; reset makes a new one."""
    if reset or not user.calendar_token:
        user.calendar_token = secrets.token_urlsafe(32)
        db.session.commit()
    return user.calendar_token


def personal_feed(token: str) -> str:
    user = db.session.scalar(sa.select(User).where(User.calendar_token == token))
    if user is None or not user.is_active:
        raise APIError(404, "not_found", "Unknown calendar link.")
    today = today_jst()
    start, end = today - FEED_PAST, today + FEED_FUTURE
    lang = user.preferred_lang
    items = [ics_event(e, lang) for e in events_between(start, end, user)]
    items += [ics_deadline(a, lang) for a in deadlines_between(start, end, user)]
    name = "NxtStep: my favorites" if lang == Lang.EN else "NxtStep：お気に入り"
    return ics.calendar(items, name)
