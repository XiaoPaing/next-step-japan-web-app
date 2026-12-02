"""Favorites (HLD M4, F3 step 1): add, list with details, remove, only my own."""

from datetime import timedelta

import pytest

from app.timeutil import now_utc, today_jst
from tests.test_admin import catalog  # noqa: F401  (pytest fixture)
from tests.test_auth import bearer, login

F = "/api/v1/favorites"


@pytest.fixture
def student(client, make_user):
    make_user(email="student@example.com")
    return bearer(login(client, email="student@example.com").get_json()["access_token"])


def add(client, headers, target_type, target_id):
    return client.post(
        F, json={"target_type": target_type, "target_id": target_id}, headers=headers
    )


def test_guests_cannot_use_favorites(client):
    assert client.get(F).status_code == 401
    assert client.post(F, json={"target_type": "school", "target_id": 1}).status_code == 401


def test_add_list_and_remove(client, db, catalog, student):  # noqa: F811
    soon = today_jst() + timedelta(days=10)
    catalog.admission.application_end = soon
    catalog.event.start_at = now_utc() + timedelta(days=3)
    db.session.commit()

    first = add(client, student, "school", catalog.school.id)
    assert first.status_code == 201
    assert add(client, student, "school", catalog.school.id).status_code == 200  # again: fine
    assert add(client, student, "major", catalog.major.id).status_code == 201
    assert add(client, student, "scholarship", catalog.scholarship.id).status_code == 201
    assert add(client, student, "event", catalog.event.id).status_code == 201

    body = client.get(F, headers=student).get_json()
    assert [f["target_type"] for f in body] == [
        "event",
        "scholarship",
        "major",
        "school",
    ]  # newest first
    by_type = {f["target_type"]: f["item"] for f in body}
    assert by_type["school"]["school"]["slug"] == "minato-intl"
    assert by_type["school"]["next_deadline"] == soon.isoformat()
    assert by_type["school"]["next_open_campus"] is not None
    assert by_type["major"]["name_en"] == "Computer Science"
    assert by_type["major"]["school"]["name_ja"] == "港国際大学"
    assert by_type["major"]["next_deadline"] == soon.isoformat()
    assert by_type["scholarship"]["slug"] == "sakura"
    assert by_type["scholarship"]["amount"] == 50_000
    assert by_type["event"]["name_ja"] == "オープンキャンパス"

    only_majors = client.get(f"{F}?type=major", headers=student).get_json()
    assert [f["target_type"] for f in only_majors] == ["major"]

    ids = client.get(f"{F}/ids", headers=student).get_json()
    assert len(ids) == 4 and set(ids[0]) == {"id", "target_type", "target_id"}

    assert client.delete(f"{F}/{first.get_json()['id']}", headers=student).status_code == 204
    assert len(client.get(F, headers=student).get_json()) == 3


def test_only_published_things_can_be_favorited(client, catalog, student):  # noqa: F811
    assert add(client, student, "school", catalog.draft.id).status_code == 404
    assert add(client, student, "school", 999_999).status_code == 404
    assert add(client, student, "planet", 1).status_code == 422
    assert add(client, student, "school", 0).status_code == 422


def test_unpublished_later_shows_as_unavailable(client, db, catalog, student):  # noqa: F811
    add(client, student, "major", catalog.major.id)
    catalog.school.status = "archived"  # the major's school is taken down
    db.session.commit()

    [favorite] = client.get(F, headers=student).get_json()
    assert favorite["item"] is None  # still listed, so the student can remove it


def test_past_dates_are_not_shown_as_next(client, db, catalog, student):  # noqa: F811
    catalog.admission.application_end = today_jst() - timedelta(days=1)
    catalog.scholarship.application_end = today_jst() - timedelta(days=1)
    catalog.event.start_at = now_utc() - timedelta(days=1)
    db.session.commit()
    add(client, student, "school", catalog.school.id)
    add(client, student, "scholarship", catalog.scholarship.id)

    items = {f["target_type"]: f["item"] for f in client.get(F, headers=student).get_json()}
    assert items["school"]["next_deadline"] is None
    assert items["school"]["next_open_campus"] is None
    assert items["scholarship"]["next_deadline"] is None


def test_favorites_are_private(client, make_user, catalog, student):  # noqa: F811
    mine = add(client, student, "school", catalog.school.id).get_json()
    make_user(email="other@example.com")
    other = bearer(login(client, email="other@example.com").get_json()["access_token"])

    assert client.get(F, headers=other).get_json() == []
    assert client.delete(f"{F}/{mine['id']}", headers=other).status_code == 404
    assert len(client.get(F, headers=student).get_json()) == 1
