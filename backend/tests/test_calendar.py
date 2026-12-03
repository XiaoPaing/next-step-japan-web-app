"""Open campus calendar (HLD M5, F4): range, my favorites, .ics files, personal feed."""

from datetime import UTC, date, datetime, timedelta

from app import ics
from app.models import OpenCampusEvent
from app.timeutil import jst, today_jst
from tests.test_admin import catalog  # noqa: F401  (pytest fixture)
from tests.test_favorites import student  # noqa: F401  (pytest fixture)

E = "/api/v1/events"


def month_of(day: date) -> str:
    first = day.replace(day=1)
    last = (first + timedelta(days=32)).replace(day=1) - timedelta(days=1)
    return f"from={first}&to={last}"


# ---------- .ics format ----------


def test_ics_escapes_folds_and_uses_utc():
    text = ics.calendar(
        [
            ics.IcsEvent(
                uid="event-1@nxtstep",
                summary="港国際大学: オープンキャンパス, 留学生向け; 説明会あり" * 2,
                start=jst(date(2026, 12, 12), 10),
            ),
            ics.IcsEvent(uid="deadline-2@nxtstep", summary="Deadline", start=date(2027, 1, 9)),
        ]
    )

    lines = text.split("\r\n")
    assert lines[0] == "BEGIN:VCALENDAR" and text.endswith("END:VCALENDAR\r\n")
    assert "DTSTART:20261212T010000Z" in lines  # 10:00 in Japan = 01:00 UTC
    assert "DTEND:20261212T030000Z" in lines  # no end time -> 2 hours
    assert "DTSTART;VALUE=DATE:20270109" in lines and "DTEND;VALUE=DATE:20270110" in lines
    assert all(len(line.encode()) <= 75 for line in lines)  # folded
    unfolded = text.replace("\r\n ", "")
    assert "オープンキャンパス\\, 留学生向け\\; 説明会あり" in unfolded  # escaped


# ---------- GET /events ----------


def test_events_and_deadlines_in_a_month(client, db, catalog):  # noqa: F811
    day = today_jst() + timedelta(days=3)
    catalog.event.start_at = jst(day, 10)
    catalog.admission.application_end = day
    db.session.add(  # a draft event is never shown
        OpenCampusEvent(
            school=catalog.school, title_ja="下書き", start_at=jst(day, 13), status="draft"
        )
    )
    db.session.commit()

    body = client.get(f"{E}?{month_of(day)}").get_json()

    [event] = body["events"]
    assert event["title_ja"] == "オープンキャンパス"
    assert event["school"]["slug"] == "minato-intl"
    [deadline] = body["deadlines"]
    assert deadline["date"] == day.isoformat()
    assert deadline["major"]["name_en"] == "Computer Science"
    assert deadline["school"]["name_ja"] == "港国際大学"


def test_the_range_uses_japan_days(client, db, catalog):  # noqa: F811
    # 2027-03-01 00:30 in Japan is still February 28 in UTC: it belongs to March.
    catalog.event.start_at = datetime(2027, 2, 28, 15, 30, tzinfo=UTC)
    db.session.commit()

    assert client.get(f"{E}?from=2027-02-01&to=2027-02-28").get_json()["events"] == []
    assert len(client.get(f"{E}?from=2027-03-01&to=2027-03-31").get_json()["events"]) == 1


def test_bad_ranges(client):
    assert client.get(f"{E}?from=2027-01-10&to=2027-01-01").status_code == 422
    assert client.get(f"{E}?from=2027-01-01&to=2027-12-31").status_code == 422  # too long
    assert client.get(f"{E}?from=2027-01-01").status_code == 422


def test_my_favorites_only(client, db, catalog, student):  # noqa: F811
    day = today_jst() + timedelta(days=3)
    catalog.event.start_at = jst(day, 10)
    catalog.admission.application_end = day
    db.session.commit()
    url = f"{E}?{month_of(day)}&mine=true"

    assert client.get(url).status_code == 401  # needs sign-in
    nothing = client.get(url, headers=student).get_json()
    assert nothing == {"events": [], "deadlines": []}

    client.post(
        "/api/v1/favorites",
        json={"target_type": "school", "target_id": catalog.school.id},
        headers=student,
    )
    mine = client.get(url, headers=student).get_json()
    assert len(mine["events"]) == 1 and len(mine["deadlines"]) == 1


# ---------- .ics downloads and the personal feed ----------


def test_one_event_and_one_deadline_as_files(client, db, catalog):  # noqa: F811
    catalog.event.title_en = "Open Campus"
    catalog.school.website = "https://example.com/minato"
    db.session.commit()

    response = client.get(f"{E}/{catalog.event.id}.ics")
    assert response.status_code == 200
    assert response.headers["Content-Type"] == "text/calendar; charset=utf-8"
    assert "attachment" in response.headers["Content-Disposition"]
    text = response.get_data(as_text=True)
    assert "SUMMARY:Minato: Open Campus" in text
    assert "URL:http://localhost:5173/schools/minato-intl" in text

    ja = client.get(f"{E}/{catalog.event.id}.ics?lang=ja").get_data(as_text=True)
    assert "SUMMARY:港国際大学: オープンキャンパス" in ja

    deadline = client.get(f"/api/v1/deadlines/{catalog.admission.id}.ics").get_data(as_text=True)
    assert "DTSTART;VALUE=DATE:20261231" in deadline
    assert "Application deadline: Minato · Computer Science" in deadline.replace("\r\n ", "")


def test_unpublished_has_no_file(client, db, catalog):  # noqa: F811
    catalog.school.status = "archived"
    db.session.commit()
    assert client.get(f"{E}/{catalog.event.id}.ics").status_code == 404
    assert client.get(f"/api/v1/deadlines/{catalog.admission.id}.ics").status_code == 404
    assert client.get(f"{E}/999999.ics").status_code == 404


def test_personal_feed(client, db, catalog, student):  # noqa: F811
    catalog.event.start_at = jst(today_jst() + timedelta(days=10), 10)
    db.session.commit()
    assert client.get("/api/v1/me/calendar-feed").status_code == 401

    token = client.get("/api/v1/me/calendar-feed", headers=student).get_json()["token"]
    assert len(token) >= 40
    assert client.get("/api/v1/me/calendar-feed", headers=student).get_json()["token"] == token

    empty = client.get(f"/api/v1/calendar/{token}.ics").get_data(as_text=True)
    assert "BEGIN:VEVENT" not in empty  # no favorites yet

    client.post(
        "/api/v1/favorites",
        json={"target_type": "event", "target_id": catalog.event.id},
        headers=student,
    )
    feed = client.get(f"/api/v1/calendar/{token}.ics").get_data(as_text=True)
    assert f"UID:event-{catalog.event.id}@nxtstep" in feed

    new = client.post("/api/v1/me/calendar-feed", headers=student).get_json()["token"]
    assert new != token
    assert client.get(f"/api/v1/calendar/{token}.ics").status_code == 404  # old link stops
    assert client.get(f"/api/v1/calendar/{new}.ics").status_code == 200
