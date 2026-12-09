"""Browser protections on API answers, and safe links only (security pass, Final step)."""

from marshmallow import Schema

from app.schemas.admin import Link
from tests.test_auth import bearer, login


def test_every_answer_has_the_basic_protections(client):
    response = client.get("/api/v1/health")
    assert response.headers["X-Content-Type-Options"] == "nosniff"
    assert response.headers["X-Frame-Options"] == "DENY"
    assert response.headers["Referrer-Policy"] == "no-referrer"


def test_public_answers_may_be_cached(client):
    response = client.get("/api/v1/health")
    assert response.headers.get("Cache-Control") != "no-store"


def test_personal_answers_are_never_cached(client, make_user):
    make_user(email="person@example.com")
    signed_in = login(client, email="person@example.com")
    assert signed_in.headers["Cache-Control"] == "no-store"  # contains the access token

    token = signed_in.get_json()["access_token"]
    me = client.get("/api/v1/me", headers=bearer(token))
    assert me.status_code == 200
    assert me.headers["Cache-Control"] == "no-store"


class _LinkOnly(Schema):
    link = Link()


def test_links_must_be_web_addresses():
    schema = _LinkOnly()
    assert schema.validate({"link": "https://www.teu.ac.jp/"}) == {}
    assert schema.validate({"link": "http://example.com/a"}) == {}
    for unsafe in ("javascript:alert(1)", "data:text/html,hi", "ftp://files.example.com/a"):
        assert "link" in schema.validate({"link": unsafe}), unsafe
