"""Email verification and password reset (links sent by email)."""

import re
from datetime import timedelta

from tests.test_auth import bearer, login, refresh, register


def link_token(email) -> str:
    return re.search(r"token=(\S+)", email.text).group(1)


# ---------- Verify email ----------


def test_verify_email_with_link(client, db, outbox):
    token = register(client).get_json()["access_token"]

    res = client.post("/api/v1/auth/verify-email", json={"token": link_token(outbox[0])})

    assert res.status_code == 200
    me = client.get("/api/v1/me", headers=bearer(token)).get_json()
    assert me["email_verified"] is True


def test_verify_email_bad_link(client, db):
    res = client.post("/api/v1/auth/verify-email", json={"token": "made-up"})

    assert res.status_code == 400
    assert res.get_json()["error"]["code"] == "link_invalid"


def test_verify_email_expired_link(app, client, db, outbox, monkeypatch):
    register(client)
    monkeypatch.setitem(app.config, "EMAIL_VERIFY_MAX_AGE", timedelta(seconds=-1))

    res = client.post("/api/v1/auth/verify-email", json={"token": link_token(outbox[0])})

    assert res.status_code == 400
    assert res.get_json()["error"]["code"] == "link_expired"


def test_resend_verification(client, db, outbox):
    token = register(client).get_json()["access_token"]

    res = client.post("/api/v1/auth/resend-verification", headers=bearer(token))

    assert res.status_code == 202
    assert len(outbox) == 2


def test_resend_when_already_verified(client, make_user, outbox):
    make_user(email_verified=True)
    token = login(client).get_json()["access_token"]

    res = client.post("/api/v1/auth/resend-verification", headers=bearer(token))

    assert "already confirmed" in res.get_json()["message"]
    assert outbox == []


# ---------- Password reset ----------


def request_reset(client, email="student@example.com"):
    return client.post("/api/v1/auth/password-reset", json={"email": email})


def confirm_reset(client, token, password="brand-new-pass"):
    return client.post(
        "/api/v1/auth/password-reset/confirm", json={"token": token, "password": password}
    )


def test_reset_request_sends_email(client, make_user, outbox):
    make_user()
    res = request_reset(client)

    assert res.status_code == 202
    assert len(outbox) == 1
    assert "/reset-password?token=" in outbox[0].text


def test_reset_request_unknown_email_gives_same_answer(client, make_user, outbox):
    make_user()
    known = request_reset(client).get_json()
    unknown = request_reset(client, email="nobody@example.com").get_json()

    assert known == unknown
    assert len(outbox) == 1  # only the real account got an email


def test_reset_changes_password(client, make_user, outbox):
    make_user()
    request_reset(client)

    res = confirm_reset(client, link_token(outbox[0]))

    assert res.status_code == 200
    assert login(client, password="secret-pass-1").status_code == 401  # old password
    assert login(client, password="brand-new-pass").status_code == 200


def test_reset_cancels_existing_sessions(app, client, make_user, outbox):
    make_user()
    login(client)
    request_reset(client)
    confirm_reset(client, link_token(outbox[0]))

    assert refresh(client).status_code == 401


def test_reset_link_works_only_once(client, make_user, outbox):
    make_user()
    request_reset(client)
    token = link_token(outbox[0])
    confirm_reset(client, token)

    res = confirm_reset(client, token, password="another-new-pass")

    assert res.status_code == 400
    assert res.get_json()["error"]["code"] == "link_used"


def test_reset_needs_a_long_enough_password(client, make_user, outbox):
    make_user()
    request_reset(client)

    res = confirm_reset(client, link_token(outbox[0]), password="short")

    assert res.status_code == 422
