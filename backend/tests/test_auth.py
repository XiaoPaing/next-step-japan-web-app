"""Sign up, sign in, refresh, sign out (HLD F1)."""

from datetime import UTC, datetime, timedelta

import sqlalchemy as sa

from app.models import NotificationSettings, RefreshToken, User

REFRESH_PATH = "/api/v1/auth"


def register(client, **overrides):
    body = {
        "email": "new@example.com",
        "password": "secret-pass-1",
        "display_name": "Hset",
        "preferred_lang": "en",
        "agree_privacy": True,
        **overrides,
    }
    return client.post("/api/v1/auth/register", json=body)


def login(client, email="student@example.com", password="secret-pass-1"):
    return client.post("/api/v1/auth/login", json={"email": email, "password": password})


def refresh(client, csrf=True):
    headers = {}
    if csrf:
        cookie = client.get_cookie("csrf_refresh_token")
        headers["X-CSRF-TOKEN"] = cookie.value if cookie else ""
    return client.post("/api/v1/auth/refresh", headers=headers)


def bearer(token):
    return {"Authorization": f"Bearer {token}"}


def tokens_in_db(db, user_id):
    return db.session.scalars(sa.select(RefreshToken).where(RefreshToken.user_id == user_id)).all()


# ---------- Register ----------


def test_register_creates_account_and_signs_in(client, db, outbox):
    res = register(client, email="New@Example.com")

    assert res.status_code == 201
    body = res.get_json()
    assert body["access_token"]
    assert body["user"]["email"] == "new@example.com"  # saved in lower case
    assert body["user"]["role"] == "student"
    assert body["user"]["email_verified"] is False
    assert "password" not in str(body)

    # Refresh token: HttpOnly cookie, only sent to /api/v1/auth
    cookie = client.get_cookie("refresh_token_cookie", path=REFRESH_PATH)
    assert cookie is not None and cookie.http_only
    assert client.get_cookie("csrf_refresh_token") is not None

    user = db.session.scalar(sa.select(User).where(User.email == "new@example.com"))
    assert db.session.get(NotificationSettings, user.id) is not None
    assert len(tokens_in_db(db, user.id)) == 1


def test_refresh_cookie_lasts_7_days_like_the_token(client, db):
    register(client)

    for name, path in [("refresh_token_cookie", REFRESH_PATH), ("csrf_refresh_token", "/")]:
        cookie = client.get_cookie(name, path=path)
        days_left = (cookie.expires - datetime.now(UTC)).total_seconds() / 86400
        assert 6.9 < days_left <= 7, name


def test_register_sends_verification_email(client, db, outbox):
    register(client, preferred_lang="ja")

    assert len(outbox) == 1
    assert outbox[0].to == "new@example.com"
    assert "メールアドレスの確認" in outbox[0].subject  # in the user's language
    assert "http://localhost:5173/verify-email?token=" in outbox[0].text


def test_register_same_email_twice(client, db):
    register(client)
    res = register(client, email="NEW@example.com")

    assert res.status_code == 409
    assert res.get_json()["error"]["code"] == "email_taken"


def test_register_checks_fields(client, db):
    res = register(client, password="short", email="not-an-email", agree_privacy=False)

    assert res.status_code == 422
    fields = res.get_json()["error"]["details"]["json"]
    assert {"password", "email", "agree_privacy"} <= set(fields)


# ---------- Login ----------


def test_login(client, make_user):
    make_user()
    res = login(client)

    assert res.status_code == 200
    assert res.get_json()["user"]["email"] == "student@example.com"
    assert client.get_cookie("refresh_token_cookie", path=REFRESH_PATH) is not None


def test_login_email_is_case_insensitive(client, make_user):
    make_user()
    assert login(client, email="  Student@Example.COM ").status_code == 200


def test_login_wrong_password_and_unknown_email_look_the_same(client, make_user):
    make_user()
    wrong_password = login(client, password="wrong-password")
    unknown_email = login(client, email="nobody@example.com")

    for res in (wrong_password, unknown_email):
        assert res.status_code == 401
        assert res.get_json()["error"] == {
            "code": "invalid_credentials",
            "message": "Email or password is wrong.",
        }


def test_login_disabled_account(client, make_user):
    make_user(is_active=False)
    res = login(client)

    assert res.status_code == 403
    assert res.get_json()["error"]["code"] == "account_disabled"


def test_login_is_rate_limited(client, make_user):
    make_user()
    for _ in range(5):
        login(client, password="guess-guess")
    res = login(client)  # 6th try in one minute, even with the right password

    assert res.status_code == 429
    assert res.get_json()["error"]["code"] == "rate_limited"


# ---------- Refresh ----------


def test_refresh_gives_new_tokens_and_rotates(client, db, make_user):
    user = make_user()
    login(client)
    old = tokens_in_db(db, user.id)[0].jti

    res = refresh(client)

    assert res.status_code == 200
    assert res.get_json()["access_token"]
    db.session.expire_all()
    tokens = {t.jti: t for t in tokens_in_db(db, user.id)}
    assert len(tokens) == 2
    assert tokens[old].revoked_at is not None  # the old one is used up


def test_refresh_needs_csrf_header(client, make_user):
    make_user()
    login(client)
    res = refresh(client, csrf=False)

    assert res.status_code == 401
    assert res.get_json()["error"]["code"] == "csrf_failed"


def test_refresh_without_cookie(client, db):
    res = refresh(client)

    assert res.status_code == 401
    assert res.get_json()["error"]["code"] == "unauthorized"


def test_reusing_an_old_refresh_token_signs_out_everywhere(app, client, db, make_user):
    user = make_user()
    login(client)
    stolen = client.get_cookie("refresh_token_cookie", path=REFRESH_PATH).value
    stolen_csrf = client.get_cookie("csrf_refresh_token").value
    refresh(client)  # the real user refreshes: "stolen" token is now replaced

    # Pretend the replacement happened 1 minute ago (after the 30-second grace).
    db.session.execute(
        sa.update(RefreshToken)
        .where(RefreshToken.revoked_at.is_not(None))
        .values(revoked_at=datetime.now(UTC) - timedelta(minutes=1))
    )
    db.session.commit()

    attacker = app.test_client()
    attacker.set_cookie("refresh_token_cookie", stolen, path=REFRESH_PATH)
    attacker.set_cookie("csrf_refresh_token", stolen_csrf)
    res = attacker.post("/api/v1/auth/refresh", headers={"X-CSRF-TOKEN": stolen_csrf})

    assert res.status_code == 401
    db.session.expire_all()
    assert all(t.revoked_at is not None for t in tokens_in_db(db, user.id))
    assert refresh(client).status_code == 401  # the real user is signed out too


# ---------- Logout ----------


def test_logout_cancels_the_session(client, db, make_user):
    user = make_user()
    login(client)

    res = client.post(
        "/api/v1/auth/logout",
        headers={"X-CSRF-TOKEN": client.get_cookie("csrf_refresh_token").value},
    )

    assert res.status_code == 204
    assert client.get_cookie("refresh_token_cookie", path=REFRESH_PATH) is None
    db.session.expire_all()
    assert tokens_in_db(db, user.id)[0].revoked_at is not None


def test_logout_without_session_still_works(client, db):
    assert client.post("/api/v1/auth/logout").status_code == 204


# ---------- /me ----------


def test_me_needs_sign_in(client, db):
    res = client.get("/api/v1/me")

    assert res.status_code == 401
    assert res.get_json()["error"]["code"] == "unauthorized"


def test_me_with_access_token(client, make_user):
    make_user(jlpt_level=2)
    token = login(client).get_json()["access_token"]

    res = client.get("/api/v1/me", headers=bearer(token))

    assert res.status_code == 200
    assert res.get_json()["email"] == "student@example.com"
    assert res.get_json()["jlpt_level"] == "N2"


def test_me_with_bad_token(client, db):
    res = client.get("/api/v1/me", headers=bearer("not.a.token"))

    assert res.status_code == 401
    assert res.get_json()["error"]["code"] == "token_invalid"


def test_me_with_expired_token(app, client, make_user):
    from flask_jwt_extended import create_access_token

    user = make_user()
    with app.app_context():
        token = create_access_token(identity=str(user.id), expires_delta=timedelta(seconds=-1))

    res = client.get("/api/v1/me", headers=bearer(token))

    assert res.status_code == 401
    assert res.get_json()["error"]["code"] == "token_expired"


def test_disabled_user_cannot_use_old_token(client, db, make_user):
    user = make_user()
    token = login(client).get_json()["access_token"]
    user.is_active = False
    db.session.commit()

    res = client.get("/api/v1/me", headers=bearer(token))

    assert res.status_code == 401
    assert res.get_json()["error"]["code"] == "account_unavailable"


def test_update_me(client, make_user):
    make_user()
    token = login(client).get_json()["access_token"]

    res = client.patch(
        "/api/v1/me",
        headers=bearer(token),
        json={"display_name": "  Hset  ", "preferred_lang": "ja", "jlpt_level": "n3"},
    )

    assert res.status_code == 200
    body = res.get_json()
    assert body["display_name"] == "Hset"
    assert body["preferred_lang"] == "ja"
    assert body["jlpt_level"] == "N3"


def test_update_me_rejects_bad_values(client, make_user):
    make_user()
    token = login(client).get_json()["access_token"]

    res = client.patch(
        "/api/v1/me", headers=bearer(token), json={"jlpt_level": "N7", "preferred_lang": "fr"}
    )

    assert res.status_code == 422
    assert {"jlpt_level", "preferred_lang"} <= set(res.get_json()["error"]["details"]["json"])


def test_update_me_cannot_change_role(client, make_user):
    make_user()
    token = login(client).get_json()["access_token"]

    res = client.patch("/api/v1/me", headers=bearer(token), json={"role": "admin"})

    assert res.status_code == 422  # unknown field refused
