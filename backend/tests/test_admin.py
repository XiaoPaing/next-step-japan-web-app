"""Admin API (HLD M9, flow F7): drafts are edited directly, published records only
through change proposals, admins only, everything in the audit log."""

from datetime import UTC, date, datetime
from types import SimpleNamespace

import pytest
import sqlalchemy as sa

from app.models import (
    Admission,
    AuditLog,
    Campus,
    ChangeProposal,
    Major,
    OpenCampusEvent,
    Scholarship,
    School,
)
from tests.test_auth import bearer, login

A = "/api/v1/admin"


@pytest.fixture
def catalog(db):
    """A small catalog: one published school with everything, a draft school, a scholarship."""
    school = School(
        slug="minato-intl",
        type="university",
        name_ja="港国際大学",
        name_en="Minato",
        ownership="private",
        prefecture="tokyo",
        status="published",
    )
    campus = Campus(school=school, name_ja="芝浦キャンパス", name_en="Shibaura")
    other = School(
        slug="other-school",
        type="vocational",
        name_ja="別の学校",
        ownership="private",
        prefecture="osaka",
        status="published",
    )
    other_campus = Campus(school=other, name_ja="大阪キャンパス")
    major = Major(
        school=school,
        campus=campus,
        code="cs",
        name_ja="情報科学科",
        name_en="Computer Science",
        field="it",
        tuition_yearly=1_380_000,
        status="published",
    )
    admission = Admission(
        major=major,
        year=2027,
        exam_types=["eju"],
        application_start=date(2026, 12, 1),
        application_end=date(2026, 12, 31),
        status="published",
    )
    event = OpenCampusEvent(
        school=school,
        title_ja="オープンキャンパス",
        start_at=datetime(2026, 12, 12, 1, tzinfo=UTC),
        status="published",
    )
    draft = School(
        slug="draft-school",
        type="college",
        name_ja="下書きの学校",
        ownership="private",
        prefecture="tokyo",
        status="draft",
    )
    scholarship = Scholarship(
        slug="sakura",
        name_ja="さくら奨学金",
        provider_ja="さくら財団",
        provider_type="private_foundation",
        amount_type="monthly",
        amount=50_000,
        status="published",
    )
    db.session.add_all([school, other, other_campus, major, admission, event, draft, scholarship])
    db.session.commit()
    return SimpleNamespace(
        school=school,
        campus=campus,
        other=other,
        other_campus=other_campus,
        major=major,
        admission=admission,
        event=event,
        draft=draft,
        scholarship=scholarship,
    )


@pytest.fixture
def admin(client, make_user):
    make_user(email="admin@example.com", role="admin", display_name="Admin Hset")
    return bearer(login(client, email="admin@example.com").get_json()["access_token"])


def proposals(db, **where):
    query = sa.select(ChangeProposal).order_by(ChangeProposal.id)
    for key, value in where.items():
        query = query.where(getattr(ChangeProposal, key) == value)
    return db.session.scalars(query).all()


def audit_actions(db) -> list[str]:
    return [a.action for a in db.session.scalars(sa.select(AuditLog).order_by(AuditLog.id))]


# ---------- Who can use it ----------


def test_guests_and_students_are_refused(client, make_user, catalog):
    assert client.get(f"{A}/schools").status_code == 401

    make_user(email="student@example.com")
    student = bearer(login(client).get_json()["access_token"])
    res = client.get(f"{A}/schools", headers=student)
    assert res.status_code == 403
    assert res.get_json()["error"]["code"] == "forbidden"
    assert (
        client.patch(
            f"{A}/schools/{catalog.school.id}", json={"name_en": "x"}, headers=student
        ).status_code
        == 403
    )


# ---------- Lists ----------


def test_school_list_includes_drafts(client, admin, catalog):
    body = client.get(f"{A}/schools", headers=admin).get_json()

    assert body["total"] == 3
    rows = {r["slug"]: r for r in body["items"]}
    assert rows["draft-school"]["status"] == "draft"
    assert rows["minato-intl"]["majors_count"] == 1
    assert rows["minato-intl"]["pending_count"] == 0


def test_school_list_search_and_status(client, admin, catalog):
    assert [
        r["slug"] for r in client.get(f"{A}/schools?q=minato", headers=admin).get_json()["items"]
    ] == ["minato-intl"]
    assert [
        r["slug"]
        for r in client.get(f"{A}/schools?status=draft", headers=admin).get_json()["items"]
    ] == ["draft-school"]


# ---------- Create ----------


NEW_SCHOOL = {
    "slug": "new-school",
    "type": "vocational",
    "name_ja": "新しい学校",
    "name_en": "New School",
    "ownership": "private",
    "prefecture": "fukuoka",
    "website": "https://example.com",
}


def test_new_school_starts_as_a_hidden_draft(client, admin, db, catalog):
    res = client.post(f"{A}/schools", json=NEW_SCHOOL, headers=admin)

    assert res.status_code == 201
    body = res.get_json()
    assert body["status"] == "draft"
    assert body["name_ja"] == "新しい学校"
    assert client.get("/api/v1/schools/new-school").status_code == 404  # students can't see it
    assert audit_actions(db) == ["create"]


def test_new_school_is_checked(client, admin, catalog):
    taken = client.post(f"{A}/schools", json={**NEW_SCHOOL, "slug": "minato-intl"}, headers=admin)
    assert taken.status_code == 409
    assert taken.get_json()["error"]["code"] == "slug_taken"

    bad = client.post(
        f"{A}/schools",
        json={
            **NEW_SCHOOL,
            "slug": "Bad Slug!",
            "prefecture": "atlantis",
            "website": "not a url",
            "name_ja": "",
        },
        headers=admin,
    )
    assert bad.status_code == 422
    assert {"slug", "prefecture", "website", "name_ja"} <= set(
        bad.get_json()["error"]["details"]["json"]
    )


# ---------- Edit a draft: saved directly ----------


def test_editing_a_draft_saves_directly(client, admin, db, catalog):
    res = client.patch(
        f"{A}/schools/{catalog.draft.id}",
        json={"name_en": "Draft School", "city_ja": "渋谷区"},
        headers=admin,
    )

    assert res.get_json() == {
        "applied": True,
        "changed_fields": ["city_ja", "name_en"],
        "change_set_id": None,
    }
    db.session.expire_all()
    assert db.session.get(School, catalog.draft.id).name_en == "Draft School"
    assert proposals(db) == []
    assert audit_actions(db) == ["update_draft"]


# ---------- Edit a published record: only proposals ----------


def test_editing_a_published_school_creates_proposals(client, admin, db, catalog):
    res = client.patch(
        f"{A}/schools/{catalog.school.id}",
        json={"name_en": "Minato International University", "has_dormitory": True, "city_en": ""},
        headers=admin,
    )

    body = res.get_json()
    assert body["applied"] is False
    assert sorted(body["changed_fields"]) == [
        "has_dormitory",
        "name_en",
    ]  # city_en "" == None: no change
    # The live record and the public page are unchanged.
    db.session.expire_all()
    assert db.session.get(School, catalog.school.id).name_en == "Minato"
    assert client.get("/api/v1/schools/minato-intl").get_json()["name_en"] == "Minato"
    # One proposal per field, in one change set
    rows = proposals(db, target_table="schools")
    assert {(p.field, p.old_value, p.new_value) for p in rows} == {
        ("name_en", "Minato", "Minato International University"),
        ("has_dormitory", False, True),
    }
    assert len({p.change_set_id for p in rows}) == 1
    assert all(p.status == "pending" and p.source == "admin_edit" for p in rows)
    assert audit_actions(db) == ["propose"]


def test_admin_sees_pending_changes(client, admin, catalog):
    client.patch(f"{A}/schools/{catalog.school.id}", json={"name_en": "New name"}, headers=admin)

    detail = client.get(f"{A}/schools/{catalog.school.id}", headers=admin).get_json()
    assert detail["name_en"] == "Minato"  # live value
    assert detail["pending"] == {"name_en": "New name"}
    assert client.get(f"{A}/summary", headers=admin).get_json()["pending_proposals"] == 1
    listed = client.get(f"{A}/schools?q=minato", headers=admin).get_json()["items"][0]
    assert listed["pending_count"] == 1


def test_a_newer_edit_replaces_the_unreviewed_one(client, admin, db, catalog):
    client.patch(f"{A}/schools/{catalog.school.id}", json={"name_en": "First try"}, headers=admin)
    client.patch(f"{A}/schools/{catalog.school.id}", json={"name_en": "Second try"}, headers=admin)

    rows = proposals(db, target_table="schools", field="name_en")
    assert [p.new_value for p in rows] == ["Second try"]


def test_saving_without_changes_does_nothing(client, admin, db, catalog):
    res = client.patch(
        f"{A}/schools/{catalog.school.id}", json={"name_ja": "港国際大学"}, headers=admin
    )

    assert res.get_json()["changed_fields"] == []
    assert proposals(db) == []


def test_proposal_list_has_readable_labels(client, admin, catalog):
    client.patch(
        f"{A}/majors/{catalog.major.id}", json={"tuition_yearly": 1_400_000}, headers=admin
    )

    item = client.get(f"{A}/proposals", headers=admin).get_json()["items"][0]
    assert item["target_label"] == "Minato · Computer Science"
    assert item["field"] == "tuition_yearly"
    assert (item["old_value"], item["new_value"]) == (1_380_000, 1_400_000)
    assert item["created_by_name"] == "Admin Hset"


# ---------- Campuses (saved directly) ----------


def test_campus_add_edit_remove(client, admin, db, catalog):
    created = client.post(
        f"{A}/schools/{catalog.school.id}/campuses",
        json={"name_ja": "白金キャンパス", "name_en": "Shirokane"},
        headers=admin,
    )
    assert created.status_code == 201
    campus_id = created.get_json()["id"]

    client.patch(f"{A}/campuses/{campus_id}", json={"name_en": "Shirokane Campus"}, headers=admin)
    names = [
        c["name_en"]
        for c in client.get(f"{A}/schools/{catalog.school.id}", headers=admin).get_json()[
            "campuses"
        ]
    ]
    assert names == ["Shibaura", "Shirokane Campus"]

    assert client.delete(f"{A}/campuses/{campus_id}", headers=admin).status_code == 204
    assert audit_actions(db) == ["create", "update", "delete"]


# ---------- Majors ----------


def test_major_create_and_detail(client, admin, catalog):
    res = client.post(
        f"{A}/schools/{catalog.school.id}/majors",
        json={
            "code": "business",
            "name_ja": "国際経営学科",
            "field": "business",
            "campus_id": catalog.campus.id,
            "degree": "bachelor",
        },
        headers=admin,
    )
    assert res.status_code == 201
    assert res.get_json()["status"] == "draft"

    detail = client.get(f"{A}/majors/{catalog.major.id}", headers=admin).get_json()
    assert detail["school"]["slug"] == "minato-intl"
    assert [c["name_en"] for c in detail["campuses"]] == ["Shibaura"]
    assert detail["admissions"][0]["year"] == 2027


def test_major_rules(client, admin, catalog):
    other_campus = client.patch(
        f"{A}/majors/{catalog.major.id}", json={"campus_id": catalog.other_campus.id}, headers=admin
    )
    assert other_campus.status_code == 422
    assert "campus_id" in other_campus.get_json()["error"]["details"]["json"]

    client.post(
        f"{A}/schools/{catalog.school.id}/majors",
        json={"code": "law", "name_ja": "法学科", "field": "law"},
        headers=admin,
    )
    taken = client.patch(f"{A}/majors/{catalog.major.id}", json={"code": "law"}, headers=admin)
    assert taken.status_code == 409

    unknown_field = client.patch(
        f"{A}/majors/{catalog.major.id}", json={"field": "magic"}, headers=admin
    )
    assert unknown_field.status_code == 422


# ---------- Admission routes ----------


def test_admission_create_and_edit(client, admin, db, catalog):
    created = client.post(
        f"{A}/majors/{catalog.major.id}/admissions",
        json={
            "year": 2027,
            "exam_types": ["own_exam", "interview"],
            "eju_subjects": [],
            "jlpt_min_level": "N3",
        },
        headers=admin,
    )
    assert created.status_code == 201
    assert created.get_json()["jlpt_min_level"] == "N3"

    client.patch(
        f"{A}/admissions/{catalog.admission.id}",
        json={"jlpt_min_level": "N2", "eju_subjects": ["japanese", "math1"]},
        headers=admin,
    )
    stored = {p.field: p.new_value for p in proposals(db, target_table="admissions")}
    assert stored == {"jlpt_min_level": "N2", "eju_subjects": ["japanese", "math1"]}


def test_admission_rules(client, admin, catalog):
    # Only the end date sent, but it is before the saved start date (Dec 1)
    early = client.patch(
        f"{A}/admissions/{catalog.admission.id}",
        json={"application_end": "2026-11-01"},
        headers=admin,
    )
    assert early.status_code == 422
    assert "application_end" in early.get_json()["error"]["details"]["json"]

    wrong = client.patch(
        f"{A}/admissions/{catalog.admission.id}",
        json={"eju_subjects": ["Japanese as a Foreign Language"], "jlpt_min_level": "N9"},
        headers=admin,
    )
    assert wrong.status_code == 422


# ---------- Open campus events ----------


def test_event_times_without_zone_are_japan_time(client, admin, catalog):
    res = client.post(
        f"{A}/schools/{catalog.school.id}/events",
        json={"title_ja": "体験入学", "start_at": "2026-12-20T10:00", "end_at": "2026-12-20T15:00"},
        headers=admin,
    )

    assert res.status_code == 201
    start = datetime.fromisoformat(res.get_json()["start_at"])
    assert start.astimezone(UTC) == datetime(2026, 12, 20, 1, 0, tzinfo=UTC)  # 10:00 JST


def test_event_end_before_start_is_refused(client, admin, catalog):
    res = client.patch(
        f"{A}/events/{catalog.event.id}",
        json={"end_at": "2026-12-12T09:00:00+09:00"},
        headers=admin,
    )

    assert res.status_code == 422


# ---------- Scholarships ----------


def test_scholarship_create_with_schools(client, admin, catalog):
    res = client.post(
        f"{A}/scholarships",
        json={
            "slug": "minato-reduction",
            "name_ja": "授業料減免",
            "provider_ja": "港国際大学",
            "provider_type": "school",
            "amount_type": "tuition_reduction",
            "reduction_rate": 30,
            "tags_en": ["Grades"],
            "tags_ja": ["成績基準あり"],
            "school_ids": [catalog.school.id],
        },
        headers=admin,
    )

    assert res.status_code == 201
    body = res.get_json()
    assert body["school_ids"] == [catalog.school.id]
    assert body["tags_ja"] == ["成績基準あり"]


def test_scholarship_school_links_go_through_review(client, admin, db, catalog):
    res = client.patch(
        f"{A}/scholarships/{catalog.scholarship.id}",
        json={"school_ids": [catalog.school.id, catalog.other.id]},
        headers=admin,
    )

    assert res.get_json()["changed_fields"] == ["school_ids"]
    proposal = proposals(db, target_table="scholarships")[0]
    assert proposal.old_value == []
    assert sorted(proposal.new_value) == sorted([catalog.school.id, catalog.other.id])

    unknown = client.patch(
        f"{A}/scholarships/{catalog.scholarship.id}", json={"school_ids": [99999]}, headers=admin
    )
    assert unknown.status_code == 422


def test_unknown_record_is_404(client, admin, catalog):
    for path in (
        "schools/99999",
        "majors/99999",
        "admissions/99999",
        "events/99999",
        "scholarships/99999",
    ):
        assert client.get(f"{A}/{path}", headers=admin).status_code == 404


def test_each_change_links_to_the_page_where_it_can_be_checked(client, admin, db, catalog):
    # A page sent with the change wins...
    client.patch(
        f"{A}/majors/{catalog.major.id}",
        json={"tuition_yearly": 1_400_000, "source_url": "https://minato.example.ac.jp/fees"},
        headers=admin,
    )
    items = client.get(f"{A}/proposals", headers=admin).get_json()["items"]
    assert {i["evidence_url"] for i in items} == {"https://minato.example.ac.jp/fees"}

    # ...otherwise the record's own source page is used.
    db.session.get(School, catalog.school.id).source_url = "https://minato.example.ac.jp/about"
    db.session.commit()
    client.patch(f"{A}/schools/{catalog.school.id}", json={"name_en": "New"}, headers=admin)
    school_change = next(
        i
        for i in client.get(f"{A}/proposals", headers=admin).get_json()["items"]
        if i["target_table"] == "schools"
    )
    assert school_change["evidence_url"] == "https://minato.example.ac.jp/about"
