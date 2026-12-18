"""Admin dashboard: numbers, records not checked for 90+ days, job runs (step 3.5)."""

from datetime import timedelta

import sqlalchemy as sa

from app import jobs
from app.models import JobRun, OpenCampusEvent
from app.timeutil import now_utc
from tests.test_admin import admin, catalog  # noqa: F401  (pytest fixtures)
from tests.test_auth import bearer, login

SECRET = {"X-Job-Secret": "s" * 40}


def stats(client, headers):
    response = client.get("/api/v1/admin/stats", headers=headers)
    assert response.status_code == 200
    return response.get_json()


def test_only_admins(client, db, make_user):
    assert client.get("/api/v1/admin/stats").status_code == 401
    make_user(email="s@example.com")
    student = bearer(login(client, email="s@example.com").get_json()["access_token"])
    assert client.get("/api/v1/admin/stats", headers=student).status_code == 403


def test_numbers(client, db, make_user, admin, catalog):  # noqa: F811
    make_user(email="new@example.com", email_verified=True)
    make_user(email="off@example.com", is_active=False)
    catalog.event.start_at = now_utc() + timedelta(days=7)  # the fixture's date may have passed
    db.session.commit()

    data = stats(client, admin)

    assert data["users"] == {"total": 3, "active": 2, "admins": 1, "verified": 1, "new_7d": 3}
    assert data["activity"] == {
        "favorites": 0, "saved_words": 0, "comments": 0, "comments_7d": 0, "open_reports": 0,
    }  # fmt: skip
    # The catalog fixture: 2 published schools (+1 draft), 1 major, 1 scholarship, 1 event.
    assert data["catalog"] == {"schools": 2, "majors": 1, "scholarships": 1, "upcoming_events": 1}


def test_records_not_checked_for_90_days(client, db, admin, catalog):  # noqa: F811
    now = now_utc()
    catalog.school.last_verified_at = now - timedelta(days=120)  # stale
    catalog.other.last_verified_at = now - timedelta(days=10)  # fine
    catalog.draft.last_verified_at = None  # draft: doesn't count
    catalog.major.last_verified_at = None  # never checked: stale, listed first
    catalog.admission.last_verified_at = now
    catalog.scholarship.last_verified_at = now - timedelta(days=91)
    catalog.event.last_verified_at = None  # upcoming: stale
    catalog.event.start_at = now + timedelta(days=7)  # the fixture's date may have passed
    past = OpenCampusEvent(
        school=catalog.school, title_ja="去年の説明会", status="published",
        start_at=now - timedelta(days=30), last_verified_at=None,
    )  # fmt: skip
    db.session.add(past)  # already happened: doesn't count
    db.session.commit()

    stale = stats(client, admin)["stale"]

    assert stale["by_kind"] == {
        "schools": 1, "majors": 1, "admissions": 0, "events": 1, "scholarships": 1,
    }  # fmt: skip
    assert stale["total"] == 4
    kinds = [(i["kind"], i["last_verified_at"] is None) for i in stale["items"]]
    assert sorted(kinds[:2]) == [("events", True), ("majors", True)]  # never checked first
    assert kinds[2:] == [("schools", False), ("scholarships", False)]  # then the oldest
    major = next(i for i in stale["items"] if i["kind"] == "majors")
    assert major["name"] == "港国際大学 / 情報科学科"
    assert major["edit_path"] == f"/admin/majors/{catalog.major.id}"


def test_job_runs_are_recorded_and_shown(client, app, db, admin, monkeypatch):  # noqa: F811
    monkeypatch.setitem(app.config, "JOB_SECRET", "s" * 40)
    client.post("/internal/jobs/daily-reminders", headers=SECRET)
    client.post("/internal/jobs/publish-hot-topics", headers=SECRET)
    client.post("/internal/jobs/hot-topics/prepare", headers=SECRET)  # AI off: "done", ok
    failed = client.post(
        "/internal/jobs/failed",
        json={"job": "hot_topics", "message": "Gemini answered HTTP 503: UNAVAILABLE"},
        headers=SECRET,
    )
    assert failed.status_code == 204
    assert (
        client.post("/internal/jobs/failed", json={"job": "x", "message": "y"}).status_code == 404
    )

    data = stats(client, admin)
    by_job = {j["job"]: j for j in data["jobs"]}
    assert by_job["daily_reminders"]["last_ok"] is True
    assert by_job["daily_reminders"]["last_message"] == "0 users emailed, 0 reminders"
    assert by_job["publish_hot_topics"]["last_message"] == "Published 0 topics."
    assert by_job["hot_topics"]["last_ok"] is False  # the latest run failed
    assert by_job["hot_topics"]["failures_7d"] == 1
    assert [f["message"] for f in data["recent_failures"]] == [
        "Gemini answered HTTP 503: UNAVAILABLE"
    ]


def test_jobs_never_run_show_empty(client, db, admin):  # noqa: F811
    data = stats(client, admin)
    assert [(j["job"], j["last_run_at"], j["last_ok"]) for j in data["jobs"]] == [
        ("daily_reminders", None, None),
        ("hot_topics", None, None),
        ("publish_hot_topics", None, None),
        ("data_check", None, None),
    ]
    assert data["recent_failures"] == []


def test_old_job_runs_are_removed(app, db, monkeypatch):
    monkeypatch.setattr(jobs, "KEEP", 3)
    with app.app_context():
        for n in range(5):
            jobs.record("hot_topics", True, f"run {n}")
        assert db.session.scalars(sa.select(JobRun.message).order_by(JobRun.id)).all() == [
            "run 2", "run 3", "run 4",
        ]  # fmt: skip
