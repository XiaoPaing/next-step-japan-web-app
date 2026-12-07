"""Comments, reports, and the admin Reports and Users pages (HLD M7, F6, step 3.4)."""

import sqlalchemy as sa

from app.models import AuditLog, Comment, Report
from tests.test_admin import admin, catalog  # noqa: F401  (pytest fixtures)
from tests.test_auth import bearer, login


def sign_in(client, make_user, email, **fields):
    make_user(email=email, display_name=email.split("@")[0], email_verified=True, **fields)
    return bearer(login(client, email=email).get_json()["access_token"])


def post(client, headers, path, body="駅から近くて便利です。"):
    return client.post(f"/api/v1/{path}/comments", json={"body": body}, headers=headers)


# ---------- Writing and reading ----------


def test_post_and_read_comments_on_school_and_major(client, db, make_user, catalog):  # noqa: F811
    aki = sign_in(client, make_user, "aki@example.com")
    school, major = f"schools/{catalog.school.id}", f"majors/{catalog.major.id}"

    made = post(client, aki, school, "  オープンキャンパスが楽しかった！  ")
    assert made.status_code == 201
    assert made.get_json() | {"created_at": None} == {
        "id": made.get_json()["id"],
        "body": "オープンキャンパスが楽しかった！",  # spaces around are removed
        "created_at": None,
        "author_name": "aki",
        "is_mine": True,
        "reported": False,
    }
    post(client, aki, school, "2つ目")
    post(client, aki, major, "学科のコメント")

    page = client.get(f"/api/v1/{school}/comments").get_json()  # anyone can read
    assert [c["body"] for c in page["items"]] == ["2つ目", "オープンキャンパスが楽しかった！"]
    assert page["total"] == 2 and page["items"][0]["is_mine"] is False  # not signed in
    mine = client.get(f"/api/v1/{school}/comments", headers=aki).get_json()
    assert mine["items"][0]["is_mine"] is True
    assert [c["body"] for c in client.get(f"/api/v1/{major}/comments").get_json()["items"]] == [
        "学科のコメント"
    ]


def test_who_can_comment(client, db, make_user, catalog):  # noqa: F811
    school = f"schools/{catalog.school.id}"
    assert post(client, {}, school).status_code == 401

    make_user(email="new@example.com", email_verified=False)
    unconfirmed = bearer(login(client, email="new@example.com").get_json()["access_token"])
    refused = post(client, unconfirmed, school)
    assert (refused.status_code, refused.get_json()["error"]["code"]) == (403, "email_not_verified")

    aki = sign_in(client, make_user, "aki@example.com")
    assert post(client, aki, f"schools/{catalog.draft.id}").status_code == 404  # not published
    assert post(client, aki, "majors/999999").status_code == 404


def test_comment_text_rules(client, db, make_user, catalog):  # noqa: F811
    aki = sign_in(client, make_user, "aki@example.com")
    school = f"schools/{catalog.school.id}"
    assert post(client, aki, school, "   ").status_code == 422
    assert post(client, aki, school, "あ" * 1001).status_code == 422
    assert post(client, aki, school, "あ" * 1000).status_code == 201
    script = post(client, aki, school, "<script>alert(1)</script>").get_json()
    assert script["body"] == "<script>alert(1)</script>"  # stored as text; React shows it as text


def test_ten_comments_an_hour(client, db, make_user, catalog):  # noqa: F811
    aki = sign_in(client, make_user, "aki@example.com")
    for n in range(10):
        assert post(client, aki, f"schools/{catalog.school.id}", f"{n}").status_code == 201
    too_many = post(client, aki, f"schools/{catalog.school.id}", "11")
    assert too_many.status_code == 429
    ben = sign_in(client, make_user, "ben@example.com")  # others can still write
    assert post(client, ben, f"schools/{catalog.school.id}").status_code == 201


def test_delete_my_own_comment_only(client, db, make_user, catalog):  # noqa: F811
    aki = sign_in(client, make_user, "aki@example.com")
    ben = sign_in(client, make_user, "ben@example.com")
    comment = post(client, aki, f"schools/{catalog.school.id}").get_json()

    assert client.delete(f"/api/v1/comments/{comment['id']}", headers=ben).status_code == 403
    assert client.delete(f"/api/v1/comments/{comment['id']}", headers=aki).status_code == 204
    assert client.get(f"/api/v1/schools/{catalog.school.id}/comments").get_json()["total"] == 0
    assert db.session.get(Comment, comment["id"]).status == "deleted"  # kept for the records


def test_comments_stay_anonymous_after_account_deletion(client, db, make_user, catalog):  # noqa: F811
    aki = sign_in(client, make_user, "aki@example.com")
    post(client, aki, f"schools/{catalog.school.id}")
    client.delete("/api/v1/me", json={"password": "secret-pass-1"}, headers=aki)

    [comment] = client.get(f"/api/v1/schools/{catalog.school.id}/comments").get_json()["items"]
    assert comment["author_name"] is None


# ---------- Reporting ----------


def report(client, headers, comment_id, reason="広告です"):
    return client.post(
        f"/api/v1/comments/{comment_id}/report", json={"reason": reason}, headers=headers
    )


def test_report_a_comment(client, db, make_user, catalog):  # noqa: F811
    aki = sign_in(client, make_user, "aki@example.com")
    ben = sign_in(client, make_user, "ben@example.com")
    comment = post(client, aki, f"schools/{catalog.school.id}").get_json()

    assert report(client, {}, comment["id"]).status_code == 401
    assert report(client, aki, comment["id"]).get_json()["error"]["code"] == "own_comment"
    assert report(client, ben, comment["id"], "  ").status_code == 422
    assert report(client, ben, comment["id"]).status_code == 201
    again = report(client, ben, comment["id"])
    assert (again.status_code, again.get_json()["error"]["code"]) == (409, "already_reported")

    seen_by_ben = client.get(f"/api/v1/schools/{catalog.school.id}/comments", headers=ben)
    assert seen_by_ben.get_json()["items"][0]["reported"] is True
    # Still shown to everyone until an admin decides (HLD: no hiding on one report).
    assert client.get(f"/api/v1/schools/{catalog.school.id}/comments").get_json()["total"] == 1


# ---------- Admin: Reports ----------


def test_admin_hides_a_reported_comment(client, db, make_user, catalog, admin):  # noqa: F811
    aki = sign_in(client, make_user, "aki@example.com")
    ben = sign_in(client, make_user, "ben@example.com")
    cho = sign_in(client, make_user, "cho@example.com")
    bad = post(client, aki, f"majors/{catalog.major.id}", "宣伝です").get_json()
    report(client, ben, bad["id"], "広告")
    report(client, cho, bad["id"], "関係ない内容")
    assert client.get("/api/v1/admin/summary", headers=admin).get_json()["open_reports"] == 1

    [item] = client.get("/api/v1/admin/reports", headers=admin).get_json()
    assert (item["body"], item["author_name"], item["status"]) == ("宣伝です", "aki", "visible")
    assert item["target_name"] == "港国際大学 / 情報科学科"
    assert item["target_path"] == f"/schools/{catalog.school.id}?major={catalog.major.id}"
    assert [(r["reason"], r["reporter_name"]) for r in item["reports"]] == [
        ("広告", "ben"),
        ("関係ない内容", "cho"),
    ]

    done = client.patch(
        f"/api/v1/admin/comments/{bad['id']}", json={"action": "hide"}, headers=admin
    )
    assert done.get_json() == {"id": bad["id"], "status": "hidden", "closed_reports": 2}
    assert client.get(f"/api/v1/majors/{catalog.major.id}/comments").get_json()["total"] == 0
    assert client.get("/api/v1/admin/reports", headers=admin).get_json() == []
    [history] = client.get("/api/v1/admin/reports?status=resolved", headers=admin).get_json()
    assert {r["action"] for r in history["reports"]} == {"hidden"}

    shown = client.patch(
        f"/api/v1/admin/comments/{bad['id']}", json={"action": "restore"}, headers=admin
    )
    assert shown.get_json()["status"] == "visible"
    assert db.session.scalars(
        sa.select(AuditLog.action).where(AuditLog.target_table == "comments")
    ).all() == [
        "hide",
        "restore",
    ]


def test_admin_dismisses_or_deletes(client, db, make_user, catalog, admin):  # noqa: F811
    aki = sign_in(client, make_user, "aki@example.com")
    ben = sign_in(client, make_user, "ben@example.com")
    fine = post(client, aki, f"schools/{catalog.school.id}", "普通の感想").get_json()
    rude = post(client, aki, f"schools/{catalog.school.id}", "ひどい言葉").get_json()
    report(client, ben, fine["id"])
    report(client, ben, rude["id"])

    client.patch(f"/api/v1/admin/comments/{fine['id']}", json={"action": "dismiss"}, headers=admin)
    client.patch(f"/api/v1/admin/comments/{rude['id']}", json={"action": "delete"}, headers=admin)

    shown = client.get(f"/api/v1/schools/{catalog.school.id}/comments").get_json()["items"]
    assert [c["body"] for c in shown] == ["普通の感想"]
    assert {r.action for r in db.session.scalars(sa.select(Report))} == {"dismissed", "deleted"}
    again = client.patch(
        f"/api/v1/admin/comments/{rude['id']}", json={"action": "restore"}, headers=admin
    )
    assert again.status_code == 409  # deleted is final


def test_reports_are_admin_only(client, db, make_user):
    aki = sign_in(client, make_user, "aki@example.com")
    assert client.get("/api/v1/admin/reports", headers=aki).status_code == 403
    assert (
        client.patch("/api/v1/admin/comments/1", json={"action": "hide"}, headers=aki).status_code
        == 403
    )
    assert client.get("/api/v1/admin/users", headers=aki).status_code == 403


# ---------- Admin: Users ----------


def test_find_users(client, db, make_user, admin):  # noqa: F811
    make_user(email="mai@example.com", display_name="Mai")
    make_user(email="ken@school.jp", display_name="Ken")

    found = client.get("/api/v1/admin/users?q=school", headers=admin).get_json()
    assert [u["email"] for u in found["items"]] == ["ken@school.jp"]
    admins = client.get("/api/v1/admin/users?role=admin", headers=admin).get_json()
    assert [u["email"] for u in admins["items"]] == ["admin@example.com"]
    assert "password_hash" not in found["items"][0]


def test_deactivate_and_promote(client, db, make_user, admin):  # noqa: F811
    mai = make_user(email="mai@example.com")
    token = bearer(login(client, email="mai@example.com").get_json()["access_token"])
    assert client.get("/api/v1/me", headers=token).status_code == 200

    off = client.patch(f"/api/v1/admin/users/{mai.id}", json={"is_active": False}, headers=admin)
    assert off.get_json()["is_active"] is False
    assert client.get("/api/v1/me", headers=token).status_code == 401  # signed out at once
    assert login(client, email="mai@example.com").status_code != 200

    client.patch(f"/api/v1/admin/users/{mai.id}", json={"is_active": True}, headers=admin)
    up = client.patch(f"/api/v1/admin/users/{mai.id}", json={"role": "admin"}, headers=admin)
    assert up.get_json()["role"] == "admin"
    actions = db.session.scalars(
        sa.select(AuditLog.details).where(AuditLog.target_table == "users")
    ).all()
    assert actions == [{"is_active": False}, {"is_active": True}, {"role": "admin"}]


def test_admins_cannot_lock_themselves_out(client, db, make_user, admin):  # noqa: F811
    me = client.get("/api/v1/me", headers=admin).get_json()
    own = client.patch(f"/api/v1/admin/users/{me['id']}", json={"role": "student"}, headers=admin)
    assert own.get_json()["error"]["code"] == "self_change"

    other = make_user(email="boss@example.com", role="admin")
    demoted = client.patch(
        f"/api/v1/admin/users/{other.id}", json={"role": "student"}, headers=admin
    )
    assert demoted.get_json()["role"] == "student"  # another admin: allowed
