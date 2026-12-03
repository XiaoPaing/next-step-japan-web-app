"""Reminder and data-change emails, settings, unsubscribe, account delete (HLD M4, F3)."""

from datetime import timedelta

import pytest
import sqlalchemy as sa

from app.models import Comment, Favorite, NotificationLog, NotificationSettings, User
from app.notifications import daily_reminders
from app.timeutil import jst, today_jst
from tests.test_admin import A, admin, catalog  # noqa: F401  (pytest fixtures)
from tests.test_auth import bearer, login
from tests.test_review import pending, propose

TODAY = today_jst()


@pytest.fixture
def fan(db, make_user, catalog):  # noqa: F811
    """A confirmed student who favorited the Minato school."""
    user = make_user(email="fan@example.com", email_verified=True, display_name="Aiko")
    db.session.add(Favorite(user_id=user.id, target_type="school", target_id=catalog.school.id))
    db.session.commit()
    return user


def soon(db, catalog, event_in=7, deadline_in=1):  # noqa: F811
    catalog.event.start_at = jst(TODAY + timedelta(days=event_in), 10)
    catalog.admission.application_end = TODAY + timedelta(days=deadline_in)
    db.session.commit()


# ---------- Daily reminders ----------


def test_one_summary_email_and_never_twice(app, db, catalog, fan, outbox):  # noqa: F811
    soon(db, catalog)

    result = daily_reminders()

    assert (result.users_emailed, result.reminders) == (1, 2)
    [email] = outbox
    assert email.to == "fan@example.com"
    assert email.subject == "NxtStep reminder: 2 upcoming dates"
    assert (
        "Tomorrow" in email.text
        and "Application deadline — Minato · Computer Science" in email.text
    )
    assert "In 7 days" in email.text and "オープンキャンパス (10:00" in email.text
    assert "/unsubscribe?token=" in email.text
    assert email.headers["List-Unsubscribe-Post"] == "List-Unsubscribe=One-Click"

    again = daily_reminders()
    assert again.users_emailed == 0 and len(outbox) == 1
    assert db.session.scalar(sa.select(sa.func.count()).select_from(NotificationLog)) == 2


def test_only_the_chosen_days(app, db, catalog, fan, outbox):  # noqa: F811
    soon(db, catalog, event_in=3, deadline_in=5)
    assert daily_reminders().users_emailed == 0  # default days are 7 and 1

    settings = db.session.get(NotificationSettings, fan.id)
    settings.remind_open_campus_days = [3]
    db.session.commit()
    assert daily_reminders().reminders == 1


def test_in_japanese(app, db, catalog, fan, outbox):  # noqa: F811
    fan.preferred_lang = "ja"
    soon(db, catalog)
    daily_reminders()
    assert outbox[0].subject == "【NxtStep】もうすぐの予定（2件）"
    assert "明日" in outbox[0].text and "出願締め切り — 港国際大学 · 情報科学科" in outbox[0].text


def test_no_email_when_not_allowed(app, db, catalog, fan, outbox):  # noqa: F811
    soon(db, catalog)
    fan.email_verified = False  # email not confirmed yet
    db.session.commit()
    assert daily_reminders().users_emailed == 0

    fan.email_verified = True
    db.session.get(NotificationSettings, fan.id).email_enabled = False  # switched off
    db.session.commit()
    assert daily_reminders().users_emailed == 0
    assert outbox == []


def test_the_job_address_needs_the_secret(app, client, db, catalog, fan, outbox, monkeypatch):  # noqa: F811
    soon(db, catalog)
    url = "/internal/jobs/daily-reminders"
    assert client.post(url).status_code == 404  # switched off: no JOB_SECRET

    monkeypatch.setitem(app.config, "JOB_SECRET", "s" * 40)  # put back after the test
    assert client.post(url, headers={"X-Job-Secret": "wrong"}).status_code == 404
    response = client.post(url, headers={"X-Job-Secret": "s" * 40})
    assert response.status_code == 200
    assert response.get_json()["users_emailed"] == 1


# ---------- "This school updated its info" ----------


def test_data_change_email_after_approval(client, db, admin, catalog, fan, outbox):  # noqa: F811
    propose(client, admin, f"schools/{catalog.school.id}", {"name_en": "Minato University"})

    client.post(f"{A}/proposals/{pending(db)[0].id}/approve", json={}, headers=admin)

    [email] = outbox
    assert email.subject == "NxtStep: Minato University updated its info"
    assert "/schools/minato-intl" in email.text

    # A second change the same day: no second email
    propose(client, admin, f"schools/{catalog.school.id}", {"city_en": "Minato"})
    client.post(f"{A}/proposals/{pending(db)[0].id}/approve", json={}, headers=admin)
    assert len(outbox) == 1


def test_a_major_change_reaches_fans_of_the_school(client, db, admin, catalog, fan, outbox):  # noqa: F811
    propose(client, admin, f"majors/{catalog.major.id}", {"tuition_yearly": 1_400_000})
    client.post(f"{A}/proposals/{pending(db)[0].id}/approve", json={}, headers=admin)
    assert len(outbox) == 1


def test_no_data_change_email_when_switched_off(client, db, admin, catalog, fan, outbox):  # noqa: F811
    db.session.get(NotificationSettings, fan.id).notify_data_change = False
    db.session.commit()
    propose(client, admin, f"schools/{catalog.school.id}", {"name_en": "Minato University"})
    client.post(f"{A}/proposals/{pending(db)[0].id}/approve", json={}, headers=admin)
    assert outbox == []


# ---------- Settings and unsubscribe ----------


def test_reminder_settings(client, fan):
    headers = bearer(login(client, email="fan@example.com").get_json()["access_token"])
    url = "/api/v1/me/notifications"

    assert client.get(url, headers=headers).get_json() == {
        "email_enabled": True,
        "remind_open_campus_days": [7, 1],
        "remind_deadline_days": [7, 1],
        "notify_data_change": True,
    }
    changed = client.patch(url, json={"remind_deadline_days": [1, 14, 3]}, headers=headers)
    assert changed.get_json()["remind_deadline_days"] == [14, 3, 1]
    assert client.patch(url, json={"remind_deadline_days": [2]}, headers=headers).status_code == 422
    assert (
        client.patch(url, json={"remind_deadline_days": [1, 1]}, headers=headers).status_code == 422
    )


def test_the_unsubscribe_link_in_the_email_works(app, client, db, catalog, fan, outbox):  # noqa: F811
    soon(db, catalog)
    daily_reminders()
    token = outbox[0].text.split("/unsubscribe?token=")[1].split()[0]

    response = client.post(f"/api/v1/notifications/unsubscribe?token={token}")

    assert response.status_code == 200
    db.session.expire_all()
    assert db.session.get(NotificationSettings, fan.id).email_enabled is False
    assert client.post("/api/v1/notifications/unsubscribe?token=bad").status_code == 400


# ---------- Delete my account ----------


def test_delete_my_account(client, db, catalog, fan):  # noqa: F811
    db.session.add(
        Comment(
            user_id=fan.id, target_type="school", target_id=catalog.school.id, body="Nice campus"
        )
    )
    db.session.commit()
    headers = bearer(login(client, email="fan@example.com").get_json()["access_token"])

    wrong = client.delete("/api/v1/me", json={"password": "nope"}, headers=headers)
    assert wrong.status_code == 400 and wrong.get_json()["error"]["code"] == "wrong_password"

    response = client.delete("/api/v1/me", json={"password": "secret-pass-1"}, headers=headers)
    assert response.status_code == 204
    db.session.expire_all()
    assert db.session.scalar(sa.select(User).where(User.email == "fan@example.com")) is None
    assert db.session.scalar(sa.select(sa.func.count()).select_from(Favorite)) == 0
    comment = db.session.scalar(sa.select(Comment))
    assert comment.user_id is None  # the comment stays, without the name
    assert login(client, email="fan@example.com").status_code == 401


def test_the_last_admin_cannot_delete_themselves(client, admin):  # noqa: F811
    response = client.delete("/api/v1/me", json={"password": "secret-pass-1"}, headers=admin)
    assert response.status_code == 409
