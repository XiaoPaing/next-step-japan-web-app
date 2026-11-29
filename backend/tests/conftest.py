"""Shared test setup. pytest loads this file automatically.

A "fixture" is something a test asks for by naming it as a parameter:
    def test_x(client): ...
pytest then builds a fresh app and test client for that test.

Database tests use TEST_DATABASE_URL (a separate, empty database). Every table
in it is deleted and recreated, so NEVER point it at your normal database.
Without TEST_DATABASE_URL, database tests are skipped.
"""

import pytest
import sqlalchemy as sa

from app import create_app
from app.extensions import db as _db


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
    return app.test_client()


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
