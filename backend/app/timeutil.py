"""Japan time helpers. Japan has no daylight saving time, so a fixed +09:00 is exact."""

from datetime import UTC, date, datetime, time, timedelta, timezone

JST = timezone(timedelta(hours=9), "JST")


def now_utc() -> datetime:
    return datetime.now(UTC)


def today_jst() -> date:
    return datetime.now(JST).date()


def jst(day: date, hour: int, minute: int = 0) -> datetime:
    """A date + time in Japan, e.g. jst(date(2026, 12, 12), 10) -> 2026-12-12 10:00 JST."""
    return datetime.combine(day, time(hour, minute), tzinfo=JST)
