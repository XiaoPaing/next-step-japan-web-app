"""Review and publish (HLD flow F7): approve, correct-then-approve, reject, publish,
unpublish, mark as checked."""

from datetime import UTC, datetime

import sqlalchemy as sa

from app.models import Admission, AuditLog, ChangeProposal, Major, School
from tests.test_admin import A, admin, catalog  # noqa: F401  (pytest fixtures)
from tests.test_auth import bearer, login


def pending(db):
    return db.session.scalars(
        sa.select(ChangeProposal)
        .where(ChangeProposal.status == "pending")
        .order_by(ChangeProposal.id)
    ).all()


def propose(client, admin, path, body):  # noqa: F811
    res = client.patch(f"{A}/{path}", json=body, headers=admin)
    assert res.status_code == 200 and res.get_json()["applied"] is False, res.get_json()


def last_actions(db, n=1):
    return [
        a.action
        for a in db.session.scalars(sa.select(AuditLog).order_by(AuditLog.id.desc()).limit(n))
    ]


# ---------- Approve ----------


def test_approve_writes_the_change_and_marks_it_checked(client, admin, db, catalog):  # noqa: F811
    propose(
        client,
        admin,
        f"schools/{catalog.school.id}",
        {"name_en": "Minato International University"},
    )
    proposal = pending(db)[0]

    res = client.post(f"{A}/proposals/{proposal.id}/approve", json={}, headers=admin)

    assert res.status_code == 204
    db.session.expire_all()
    school = db.session.get(School, catalog.school.id)
    assert school.name_en == "Minato International University"
    assert school.last_verified_at is not None  # "Last checked: today"
    assert (
        client.get("/api/v1/schools/minato-intl").get_json()["name_en"]
        == "Minato International University"
    )
    proposal = db.session.get(ChangeProposal, proposal.id)
    assert proposal.status == "approved" and proposal.reviewed_by is not None
    assert last_actions(db) == ["approve"]


def test_approve_with_a_corrected_value(client, admin, db, catalog):  # noqa: F811
    propose(client, admin, f"majors/{catalog.major.id}", {"tuition_yearly": 1_400_000})
    proposal = pending(db)[0]

    client.post(
        f"{A}/proposals/{proposal.id}/approve", json={"new_value": 1_390_000}, headers=admin
    )

    db.session.expire_all()
    assert db.session.get(Major, catalog.major.id).tuition_yearly == 1_390_000
    assert (
        db.session.get(ChangeProposal, proposal.id).new_value == 1_390_000
    )  # what was really approved


def test_a_corrected_value_is_checked_too(client, admin, db, catalog):  # noqa: F811
    propose(client, admin, f"schools/{catalog.school.id}", {"prefecture": "osaka"})
    proposal = pending(db)[0]

    res = client.post(
        f"{A}/proposals/{proposal.id}/approve", json={"new_value": "atlantis"}, headers=admin
    )

    assert res.status_code == 422
    db.session.expire_all()
    assert db.session.get(School, catalog.school.id).prefecture == "tokyo"
    assert db.session.get(ChangeProposal, proposal.id).status == "pending"


def test_reject_changes_nothing(client, admin, db, catalog):  # noqa: F811
    propose(client, admin, f"schools/{catalog.school.id}", {"name_en": "Wrong"})
    proposal = pending(db)[0]

    assert client.post(f"{A}/proposals/{proposal.id}/reject", headers=admin).status_code == 204

    db.session.expire_all()
    assert db.session.get(School, catalog.school.id).name_en == "Minato"
    assert db.session.get(ChangeProposal, proposal.id).status == "rejected"
    assert last_actions(db) == ["reject"]


def test_a_change_can_be_reviewed_only_once(client, admin, db, catalog):  # noqa: F811
    propose(client, admin, f"schools/{catalog.school.id}", {"name_en": "Once"})
    proposal = pending(db)[0]
    client.post(f"{A}/proposals/{proposal.id}/approve", json={}, headers=admin)

    again = client.post(f"{A}/proposals/{proposal.id}/reject", headers=admin)

    assert again.status_code == 409
    assert again.get_json()["error"]["code"] == "already_reviewed"


def test_changes_to_one_record_are_approved_together(client, admin, db, catalog):  # noqa: F811
    # The event is Dec 12. Move it to Dec 20, 10:00-15:00: the new start is after
    # the old end, so approving the start alone would break "end after start".
    propose(
        client,
        admin,
        f"events/{catalog.event.id}",
        {"start_at": "2026-12-20T10:00", "end_at": "2026-12-20T15:00"},
    )
    ids = [p.id for p in pending(db)]

    res = client.post(f"{A}/proposals/approve", json={"ids": ids}, headers=admin)

    assert res.status_code == 204
    assert pending(db) == []


def test_approving_together_is_all_or_nothing(client, admin, db, catalog):  # noqa: F811
    propose(
        client,
        admin,
        f"schools/{catalog.school.id}",
        {"name_en": "Fine change", "slug": "taken-later"},
    )
    # Someone else takes that slug before the review
    client.post(
        f"{A}/schools",
        json={
            "slug": "taken-later",
            "type": "college",
            "name_ja": "別",
            "ownership": "private",
            "prefecture": "tokyo",
        },
        headers=admin,
    )

    res = client.post(
        f"{A}/proposals/approve", json={"ids": [p.id for p in pending(db)]}, headers=admin
    )

    assert res.status_code == 409
    assert res.get_json()["error"]["code"] == "slug_taken"
    db.session.expire_all()
    assert db.session.get(School, catalog.school.id).name_en == "Minato"  # nothing applied
    assert len(pending(db)) == 2


def test_proposal_list_shows_the_current_value_and_history(client, admin, db, catalog):  # noqa: F811
    propose(client, admin, f"majors/{catalog.major.id}", {"tuition_yearly": 1_400_000})
    item = client.get(f"{A}/proposals", headers=admin).get_json()["items"][0]
    assert item["current_value"] == 1_380_000

    client.post(f"{A}/proposals/{item['id']}/approve", json={}, headers=admin)
    assert client.get(f"{A}/proposals", headers=admin).get_json()["items"] == []
    history = client.get(f"{A}/proposals?status=approved", headers=admin).get_json()["items"]
    assert [h["id"] for h in history] == [item["id"]]
    assert history[0]["reviewed_at"] is not None


# ---------- Publish ----------


def test_publishing_a_draft_goes_through_review(client, admin, db, catalog):  # noqa: F811
    res = client.post(f"{A}/schools/{catalog.draft.id}/publish", json={}, headers=admin)

    assert res.get_json()["proposals"] == 1
    assert client.get("/api/v1/schools/draft-school").status_code == 404  # not yet

    client.post(f"{A}/proposals/approve", json={"ids": [p.id for p in pending(db)]}, headers=admin)

    assert client.get("/api/v1/schools/draft-school").status_code == 200
    db.session.expire_all()
    assert db.session.get(School, catalog.draft.id).last_verified_at is not None


def test_publish_can_include_the_draft_parts(client, admin, db, catalog):  # noqa: F811
    major = Major(school=catalog.draft, code="web", name_ja="Web学科", field="it", status="draft")
    db.session.add(Admission(major=major, year=2027, status="draft"))
    db.session.commit()

    res = client.post(
        f"{A}/schools/{catalog.draft.id}/publish", json={"include_children": True}, headers=admin
    )

    assert res.get_json()["proposals"] == 3  # school + major + admission route
    assert {p.target_table for p in pending(db)} == {"schools", "majors", "admissions"}
    assert len({p.change_set_id for p in pending(db)}) == 1

    client.post(f"{A}/proposals/approve", json={"ids": [p.id for p in pending(db)]}, headers=admin)
    school = client.get("/api/v1/schools/draft-school").get_json()
    assert [m["code"] for m in school["majors"]] == ["web"]


def test_unpublish_hides_at_once(client, admin, db, catalog):  # noqa: F811
    res = client.post(f"{A}/schools/{catalog.school.id}/unpublish", headers=admin)

    assert res.status_code == 204
    assert client.get("/api/v1/schools/minato-intl").status_code == 404
    db.session.expire_all()
    assert db.session.get(School, catalog.school.id).status == "archived"
    assert last_actions(db) == ["unpublish"]


def test_unpublish_closes_a_waiting_publish(client, admin, db, catalog):  # noqa: F811
    client.post(f"{A}/schools/{catalog.draft.id}/publish", json={}, headers=admin)
    client.post(f"{A}/schools/{catalog.draft.id}/unpublish", headers=admin)

    assert pending(db) == []


def test_archived_records_can_be_published_again(client, admin, db, catalog):  # noqa: F811
    client.post(f"{A}/schools/{catalog.school.id}/unpublish", headers=admin)
    client.post(f"{A}/schools/{catalog.school.id}/publish", json={}, headers=admin)
    client.post(f"{A}/proposals/approve", json={"ids": [p.id for p in pending(db)]}, headers=admin)

    assert client.get("/api/v1/schools/minato-intl").status_code == 200


def test_mark_as_checked(client, admin, db, catalog):  # noqa: F811
    before = datetime.now(UTC)

    assert client.post(f"{A}/events/{catalog.event.id}/verify", headers=admin).status_code == 204

    db.session.expire_all()
    assert db.session.get(type(catalog.event), catalog.event.id).last_verified_at >= before
    assert last_actions(db) == ["verify"]


# ---------- Who can ----------


def test_students_cannot_review(client, make_user, db, catalog):  # noqa: F811
    make_user(email="student@example.com")
    student = bearer(login(client).get_json()["access_token"])

    assert (
        client.post(f"{A}/proposals/approve", json={"ids": [1]}, headers=student).status_code == 403
    )
    assert (
        client.post(f"{A}/schools/{catalog.school.id}/unpublish", headers=student).status_code
        == 403
    )


def test_unknown_kind_or_record(client, admin, catalog):  # noqa: F811
    assert client.post(f"{A}/castles/1/publish", json={}, headers=admin).status_code == 404
    assert client.post(f"{A}/proposals/99999/approve", json={}, headers=admin).status_code == 404
