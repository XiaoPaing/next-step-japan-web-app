"""login_required / admin_required: the server checks roles (HLD §10)."""

import pytest
from flask_smorest import Blueprint

from app import create_app
from app.auth import admin_required, current_user, login_required
from tests.test_auth import bearer, login


@pytest.fixture(scope="module")
def guarded_app():
    """A fresh app with two test-only routes."""
    app = create_app("testing")
    blp = Blueprint("guard_test", __name__, url_prefix="/api/v1/_test")

    @blp.route("/student")
    @login_required
    def student_area():
        return {"hello": current_user().display_name}

    @blp.route("/admin")
    @admin_required
    def admin_area():
        return {"admin": True}

    app.extensions["nxtstep_api"].register_blueprint(blp)
    return app


@pytest.fixture
def gclient(guarded_app, db):
    return guarded_app.test_client()


def token_for(client, make_user, **fields):
    make_user(email="person@example.com", **fields)
    return login(client, email="person@example.com").get_json()["access_token"]


def test_guest_is_refused(gclient):
    assert gclient.get("/api/v1/_test/student").status_code == 401
    assert gclient.get("/api/v1/_test/admin").status_code == 401


def test_student_can_enter_student_area_only(gclient, make_user):
    token = token_for(gclient, make_user, display_name="Hset")

    assert gclient.get("/api/v1/_test/student", headers=bearer(token)).get_json() == {
        "hello": "Hset"
    }
    res = gclient.get("/api/v1/_test/admin", headers=bearer(token))
    assert res.status_code == 403
    assert res.get_json()["error"]["code"] == "forbidden"


def test_admin_can_enter_admin_area(gclient, make_user):
    token = token_for(gclient, make_user, role="admin")

    assert gclient.get("/api/v1/_test/admin", headers=bearer(token)).status_code == 200


def test_demoted_admin_loses_access_immediately(gclient, db, make_user):
    token = token_for(gclient, make_user, role="admin")
    user = db.session.scalars(db.select(db.Model.registry._class_registry["User"])).one()
    user.role = "student"
    db.session.commit()

    # The token still says "admin", but the server checks the database.
    assert gclient.get("/api/v1/_test/admin", headers=bearer(token)).status_code == 403
