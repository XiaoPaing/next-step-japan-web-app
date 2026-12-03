"""Reminder and "this school updated" emails (HLD M4, flow F3).

Daily reminders (run once a day at 08:00 JST by the scheduler, step 2.5):
  1. For each student who can get emails, find the open campus events and
     application deadlines of their favorites that are N days away
     (N from their settings, default 7 and 1).
  2. Leave out everything already in notifications_log.
  3. Send ONE summary email per student, then log each item.
  Running it twice on the same day sends nothing the second time.

Data-change emails: after an admin approves a change to a published school,
major, admission route, event or scholarship, students who favorited it get
one "updated its info" email (at most one per school per day).

Who can get emails: active, email confirmed, and emails switched on in their
settings. Every email has a link to stop all emails.
"""

import logging
from dataclasses import dataclass, field
from datetime import date, timedelta

import sqlalchemy as sa
from sqlalchemy.exc import IntegrityError

from app.auth.tokens import make_unsubscribe_token
from app.calendar import deadlines_between, events_between
from app.emails import frontend_link, send_email
from app.extensions import db
from app.models import (
    Admission,
    Favorite,
    Major,
    NotificationLog,
    NotificationSettings,
    OpenCampusEvent,
    Scholarship,
    School,
    User,
)
from app.models.enums import FavoriteTarget, Lang, NotificationKind, PublishStatus
from app.timeutil import JST, today_jst

log = logging.getLogger(__name__)

ALLOWED_DAYS = [1, 3, 7, 14, 30]  # choices on My page → Reminders
WEEKDAYS = {
    "en": ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
    "ja": ["月", "火", "水", "木", "金", "土", "日"],
}


def settings_for(user: User) -> NotificationSettings:
    """The user's settings; a new row with the defaults if they have none yet."""
    settings = db.session.get(NotificationSettings, user.id)
    if settings is None:
        settings = NotificationSettings(
            user_id=user.id,
            email_enabled=True,
            remind_open_campus_days=[7, 1],
            remind_deadline_days=[7, 1],
            notify_data_change=True,
        )
        db.session.add(settings)
        db.session.flush()
    return settings


def can_email(user: User, settings: NotificationSettings) -> bool:
    return user.is_active and user.email_verified and settings.email_enabled


# ---------- Email text ----------


def _lang(user: User) -> str:
    return "ja" if user.preferred_lang == Lang.JA else "en"


def _text(ja: str | None, en: str | None, lang: str) -> str:
    return (en or ja or "") if lang == "en" else (ja or en or "")


def _day(d: date, lang: str) -> str:
    weekday = WEEKDAYS[lang][d.weekday()]
    return (
        f"{d.year}年{d.month}月{d.day}日（{weekday}）"
        if lang == "ja"
        else f"{weekday}, {d:%b} {d.day}"
    )


def _when(days: int, lang: str) -> str:
    if lang == "ja":
        return "明日" if days == 1 else f"{days}日後"
    return "Tomorrow" if days == 1 else f"In {days} days"


def _footer(user: User, lang: str) -> str:
    settings = frontend_link("/me/reminders")
    stop = frontend_link(f"/unsubscribe?token={make_unsubscribe_token(user)}")
    if lang == "ja":
        return (
            "\n\n内容は必ず学校の公式サイトで確認してください。\n\n"
            f"通知の設定を変える：{settings}\n"
            f"NxtStepからのメールをすべて止める：{stop}\n\n"
            "NxtStep（6班 卒業制作）"
        )
    return (
        "\n\nAlways confirm the details on the school's official site.\n\n"
        f"Change your reminders: {settings}\n"
        f"Stop all NxtStep emails: {stop}\n\n"
        "NxtStep (Group 6 graduation project)"
    )


def _unsubscribe_headers(user: User) -> dict[str, str]:
    """Lets Gmail and others show their own "Unsubscribe" button (one click, RFC 8058)."""
    url = frontend_link(f"/api/v1/notifications/unsubscribe?token={make_unsubscribe_token(user)}")
    return {"List-Unsubscribe": f"<{url}>", "List-Unsubscribe-Post": "List-Unsubscribe=One-Click"}


def _send(user: User, subject: str, body: str) -> None:
    send_email(user.email, subject, body + _footer(user, _lang(user)), _unsubscribe_headers(user))


# ---------- Daily reminders ----------


@dataclass
class Reminder:
    kind: NotificationKind
    target_type: str
    target_id: int
    day: date
    days_before: int
    line: str  # one line of the email
    link: str

    @property
    def key(self) -> str:
        return f"{self.day.isoformat()}:{self.days_before}"


@dataclass
class JobResult:
    users_emailed: int = 0
    reminders: int = 0
    errors: int = 0
    details: list[str] = field(default_factory=list)


def _event_line(e: OpenCampusEvent, lang: str) -> str:
    school = _text(e.school.name_ja, e.school.name_en, lang)
    time = e.start_at.astimezone(JST).strftime("%H:%M")
    place = (
        ("オンライン" if lang == "ja" else "Online")
        if e.is_online
        else _text(e.place_ja, e.place_en, lang)
    )
    extra = " · ".join(part for part in [time, place] if part)
    return f"{school} — {_text(e.title_ja, e.title_en, lang)} ({extra})"


def _deadline_line(a: Admission, lang: str) -> str:
    school = _text(a.major.school.name_ja, a.major.school.name_en, lang)
    label = "出願締め切り" if lang == "ja" else "Application deadline"
    return f"{label} — {school} · {_text(a.major.name_ja, a.major.name_en, lang)}"


def reminders_for(user: User, settings: NotificationSettings, today: date) -> list[Reminder]:
    """Everything this user should be reminded of today (before checking the log)."""
    lang = _lang(user)
    oc_days = sorted(set(settings.remind_open_campus_days))
    dl_days = sorted(set(settings.remind_deadline_days))
    found: list[Reminder] = []
    if oc_days:
        wanted = {today + timedelta(days=n): n for n in oc_days}
        for e in events_between(min(wanted), max(wanted), user):
            day = e.start_at.astimezone(JST).date()
            if day in wanted:
                found.append(Reminder(
                    NotificationKind.OPEN_CAMPUS_REMINDER, "event", e.id, day, wanted[day],
                    _event_line(e, lang), frontend_link(f"/schools/{e.school.slug}"),
                ))  # fmt: skip
    if dl_days:
        wanted = {today + timedelta(days=n): n for n in dl_days}
        for a in deadlines_between(min(wanted), max(wanted), user):
            if a.application_end in wanted:
                found.append(Reminder(
                    NotificationKind.DEADLINE_REMINDER, "admission", a.id, a.application_end,
                    wanted[a.application_end], _deadline_line(a, lang),
                    frontend_link(f"/schools/{a.major.school.slug}?major={a.major_id}"),
                ))  # fmt: skip
    found.sort(key=lambda r: (r.day, r.kind != NotificationKind.DEADLINE_REMINDER, r.line))
    return found


def _already_sent(user: User, reminders: list[Reminder]) -> set[tuple]:
    if not reminders:
        return set()
    rows = db.session.execute(
        sa.select(
            NotificationLog.kind,
            NotificationLog.target_type,
            NotificationLog.target_id,
            NotificationLog.remind_key,
        ).where(
            NotificationLog.user_id == user.id,
            NotificationLog.for_date >= min(r.day for r in reminders),
        )
    )
    return {tuple(row) for row in rows}


def _reminder_email(user: User, reminders: list[Reminder]) -> tuple[str, str]:
    lang = _lang(user)
    lines = [
        f"• {_when(r.days_before, lang)} ({_day(r.day, lang)}): {r.line}\n  {r.link}"
        for r in reminders
    ]
    if lang == "ja":
        subject = f"【NxtStep】もうすぐの予定（{len(reminders)}件）"
        intro = f"{user.display_name} さん\n\nお気に入りの学校の予定が近づいています。\n\n"
    else:
        count = f"{len(reminders)} upcoming date" + ("s" if len(reminders) > 1 else "")
        subject = f"NxtStep reminder: {count}"
        intro = f"Hi {user.display_name},\n\nThese dates from your favorites are coming up:\n\n"
    return subject, intro + "\n\n".join(lines)


def daily_reminders(today: date | None = None) -> JobResult:
    today = today or today_jst()
    result = JobResult()
    users = db.session.scalars(
        sa.select(User)
        .where(
            User.is_active,
            User.email_verified,
            sa.exists().where(Favorite.user_id == User.id),  # nothing to remind without favorites
        )
        .order_by(User.id)
    ).all()
    for user in users:
        settings = settings_for(user)
        if not can_email(user, settings):
            continue
        try:
            reminders = reminders_for(user, settings, today)
            sent = _already_sent(user, reminders)
            new = [r for r in reminders if (r.kind, r.target_type, r.target_id, r.key) not in sent]
            if not new:
                continue
            for r in new:  # log first: the unique rule stops a second job sending the same one
                db.session.add(NotificationLog(
                    user_id=user.id, kind=r.kind, target_type=r.target_type,
                    target_id=r.target_id, remind_key=r.key, for_date=r.day,
                ))  # fmt: skip
            db.session.flush()
            _send(user, *_reminder_email(user, new))
            db.session.commit()
            result.users_emailed += 1
            result.reminders += len(new)
        except IntegrityError:
            db.session.rollback()  # another run just sent it
        except Exception as error:  # one failing email must not stop the others
            db.session.rollback()
            result.errors += 1
            result.details.append(f"user {user.id}: {type(error).__name__}")
            log.exception("Reminder email failed for user %s", user.id)
    return result


# ---------- "This school updated its info" ----------


def _changed_target(
    table: str, record_id: int
) -> tuple[str, int, list[tuple[FavoriteTarget, int]]] | None:
    """(target_type, target_id, favorites that care) for a changed record, or None."""
    if table == "scholarships":
        s = db.session.get(Scholarship, record_id)
        if s is None or s.status != PublishStatus.PUBLISHED:
            return None
        return "scholarship", s.id, [(FavoriteTarget.SCHOLARSHIP, s.id)]
    school_id, major_id = None, None
    if table == "schools":
        school_id = record_id
    elif table == "majors":
        major = db.session.get(Major, record_id)
        if major is None or major.status != PublishStatus.PUBLISHED:
            return None
        school_id, major_id = major.school_id, major.id
    elif table == "admissions":
        admission = db.session.get(Admission, record_id)
        if admission is None or admission.status != PublishStatus.PUBLISHED:
            return None
        school_id, major_id = admission.major.school_id, admission.major_id
    elif table == "open_campus_events":
        event = db.session.get(OpenCampusEvent, record_id)
        if event is None or event.status != PublishStatus.PUBLISHED:
            return None
        school_id = event.school_id
    else:
        return None
    school = db.session.get(School, school_id)
    if school is None or school.status != PublishStatus.PUBLISHED:
        return None
    cares = [(FavoriteTarget.SCHOOL, school.id)]
    if major_id:
        cares.append((FavoriteTarget.MAJOR, major_id))
    return "school", school.id, cares


def data_changed(changes: list[tuple[str, int]], today: date | None = None) -> int:
    """Email students whose favorites changed. Returns how many emails were sent.

    Called after the approval is saved; errors are logged, never shown to the admin.
    """
    today = today or today_jst()
    targets: dict[tuple[str, int], set[tuple[FavoriteTarget, int]]] = {}
    for table, record_id in changes:
        found = _changed_target(table, record_id)
        if found:
            target_type, target_id, cares = found
            targets.setdefault((target_type, target_id), set()).update(cares)

    sent = 0
    for (target_type, target_id), cares in targets.items():
        user_ids = set(
            db.session.scalars(
                sa.select(Favorite.user_id).where(
                    sa.or_(
                        *[
                            sa.and_(Favorite.target_type == t, Favorite.target_id == i)
                            for t, i in cares
                        ]
                    )
                )
            )
        )
        for user in db.session.scalars(sa.select(User).where(User.id.in_(user_ids))):
            try:
                settings = settings_for(user)
                if not (can_email(user, settings) and settings.notify_data_change):
                    continue
                db.session.add(NotificationLog(
                    user_id=user.id, kind=NotificationKind.DATA_CHANGE, target_type=target_type,
                    target_id=target_id, remind_key=today.isoformat(), for_date=today,
                ))  # fmt: skip
                db.session.flush()  # already emailed about this today -> IntegrityError
                _send(user, *_data_change_email(user, target_type, target_id))
                db.session.commit()
                sent += 1
            except IntegrityError:
                db.session.rollback()
            except Exception:
                db.session.rollback()
                log.exception("Data-change email failed for user %s", user.id)
    return sent


def _data_change_email(user: User, target_type: str, target_id: int) -> tuple[str, str]:
    lang = _lang(user)
    if target_type == "scholarship":
        s = db.session.get(Scholarship, target_id)
        name, link = _text(s.name_ja, s.name_en, lang), frontend_link(f"/scholarships/{s.slug}")
    else:
        school = db.session.get(School, target_id)
        name, link = (
            _text(school.name_ja, school.name_en, lang),
            frontend_link(f"/schools/{school.slug}"),
        )
    if lang == "ja":
        return (
            f"【NxtStep】{name}の情報が更新されました",
            f"{user.display_name} さん\n\nお気に入りの「{name}」の情報が更新されました。"
            f"新しい内容を確認してください。\n\n{link}",
        )
    return (
        f"NxtStep: {name} updated its info",
        f"Hi {user.display_name},\n\n{name}, one of your favorites, has updated information. "
        f"Have a look at what changed:\n\n{link}",
    )


def unsubscribe(user: User) -> None:
    settings_for(user).email_enabled = False
    db.session.commit()
