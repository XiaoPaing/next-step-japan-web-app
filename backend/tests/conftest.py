"""Shared test setup. pytest loads this file automatically.

A "fixture" is something a test asks for by naming it as a parameter:
    def test_x(client): ...
pytest then builds a fresh app and test client for that test.

Database tests use TEST_DATABASE_URL (a separate, empty database). Every table
in it is deleted and recreated, so NEVER point it at your normal database.
Without TEST_DATABASE_URL, database tests are skipped.
"""

import os
from datetime import date, datetime

import pytest
import sqlalchemy as sa

from app import create_app
from app import timeutil as _timeutil
from app.extensions import db as _db
from app.extensions import limiter
from app.models import NotificationSettings, User
from app.security import hash_password

# Check that no test depends on today's date: run them "on another day" with
#   NXTSTEP_FAKE_TODAY=2027-06-01 pytest
# The app's clock (app/timeutil.py: today_jst, now_utc) moves to that day and keeps
# ticking. Times that are only recorded (e.g. "last sign-in") still use the real clock.
_fake_today = os.environ.get("NXTSTEP_FAKE_TODAY")
if _fake_today:
    _shift = date.fromisoformat(_fake_today) - datetime.now(_timeutil.JST).date()

    class _ShiftedDatetime(datetime):
        @classmethod
        def now(cls, tz=None):
            return super().now(tz) + _shift

    _timeutil.datetime = _ShiftedDatetime


@pytest.fixture(scope="session")
def app():
    app = create_app("testing")
    if app.config["DATABASE_CONFIGURED"]:
        with app.app_context():
            # Build every table from the models, from scratch, once per test run.
            with _db.engine.begin() as conn:
                conn.execute(sa.text("CREATE EXTENSION IF NOT EXISTS pg_trgm"))
            _db.drop_all()
            _db.create_all()
    return app


@pytest.fixture
def client(app):
    # Start every test with fresh rate-limit counters (e.g. "5 logins per minute").
    with app.app_context():
        limiter.reset()
    app.extensions.setdefault("nxtstep_outbox", []).clear()  # emails sent during this test
    return app.test_client()


@pytest.fixture
def outbox(app):
    """Emails "sent" during the test (MAIL_BACKEND = memory). Starts empty.

    The same list is cleared, never replaced, so it works with or without `client`.
    """
    emails = app.extensions.setdefault("nxtstep_outbox", [])
    emails.clear()
    return emails


@pytest.fixture
def make_user(db):
    """Create a user directly in the database: make_user(email=..., role="admin")."""

    def _make(email="student@example.com", password="secret-pass-1", **fields):
        values = {"display_name": "Test Student", **fields}
        user = User(
            email=email,
            password_hash=hash_password(password),
            notification_settings=NotificationSettings(),
            **values,
        )
        db.session.add(user)
        db.session.commit()
        return user

    return _make


@pytest.fixture
def db(app):
    """The database, emptied after each test so tests don't affect each other."""
    if not app.config["DATABASE_CONFIGURED"]:
        pytest.skip("TEST_DATABASE_URL is not set")
    with app.app_context():
        yield _db
        _db.session.rollback()
        tables = ", ".join(t.name for t in _db.Model.metadata.sorted_tables)
        _db.session.execute(sa.text(f"TRUNCATE {tables} RESTART IDENTITY CASCADE"))
        _db.session.commit()
