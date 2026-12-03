"""Writes .ics calendar files (RFC 5545), the format Apple Calendar, Outlook and
Google Calendar all read (HLD F4).

A file looks like this:

    BEGIN:VCALENDAR
    VERSION:2.0
    BEGIN:VEVENT
    UID:event-12@nxtstep
    DTSTART:20261212T010000Z
    SUMMARY:Minato University: Open Campus
    END:VEVENT
    END:VCALENDAR

Rules the format needs: lines end with CRLF, long lines are folded at 75 bytes
(the next line starts with a space), and , ; \\ and new lines in text are escaped.
"""

from dataclasses import dataclass
from datetime import UTC, date, datetime, timedelta

from app.timeutil import now_utc

DEFAULT_LENGTH = timedelta(hours=2)  # events without an end time (same as the Google link)


@dataclass
class IcsEvent:
    uid: str
    summary: str
    start: datetime | date  # date = all-day (deadlines)
    end: datetime | None = None
    location: str | None = None
    description: str | None = None
    url: str | None = None


def escape(text: str) -> str:
    return (
        text.replace("\\", "\\\\")
        .replace(";", "\\;")
        .replace(",", "\\,")
        .replace("\r\n", "\\n")
        .replace("\n", "\\n")
    )


def fold(line: str) -> str:
    """Split a line into pieces of at most 75 bytes, without cutting a character in half."""
    out, current = [], ""
    for char in line:
        limit = 75 if not out else 74  # continuation lines start with a space
        if len((current + char).encode("utf-8")) > limit:
            out.append(current)
            current = char
        else:
            current += char
    out.append(current)
    return "\r\n ".join(out)


def _utc(value: datetime) -> str:
    """2026-12-12 10:00 JST -> "20261212T010000Z" (UTC, so every app shows the right time)"""
    return value.astimezone(UTC).strftime("%Y%m%dT%H%M%SZ")


def _event_lines(event: IcsEvent, stamp: str) -> list[str]:
    lines = ["BEGIN:VEVENT", f"UID:{event.uid}", f"DTSTAMP:{stamp}"]
    if isinstance(event.start, datetime):
        end = event.end or event.start + DEFAULT_LENGTH
        lines += [f"DTSTART:{_utc(event.start)}", f"DTEND:{_utc(end)}"]
    else:  # all day: the end date is the day after (it is not included)
        lines += [
            f"DTSTART;VALUE=DATE:{event.start:%Y%m%d}",
            f"DTEND;VALUE=DATE:{event.start + timedelta(days=1):%Y%m%d}",
        ]
    lines.append(f"SUMMARY:{escape(event.summary)}")
    if event.location:
        lines.append(f"LOCATION:{escape(event.location)}")
    if event.description:
        lines.append(f"DESCRIPTION:{escape(event.description)}")
    if event.url:
        lines.append(f"URL:{event.url}")
    lines.append("END:VEVENT")
    return lines


def calendar(events: list[IcsEvent], name: str = "NxtStep") -> str:
    stamp = _utc(now_utc())
    lines = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//NxtStep//Open campus calendar//EN",
        "CALSCALE:GREGORIAN",
        "METHOD:PUBLISH",
        f"X-WR-CALNAME:{escape(name)}",
        "X-WR-TIMEZONE:Asia/Tokyo",
    ]
    for event in events:
        lines += _event_lines(event, stamp)
    lines.append("END:VCALENDAR")
    return "".join(fold(line) + "\r\n" for line in lines)
