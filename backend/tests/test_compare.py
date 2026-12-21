"""Compare (HLD M3, F2 steps 4–5): max 3, same rows for each, saved selection."""

from datetime import timedelta

from app.models import Admission, Major
from app.timeutil import now_utc, today_jst
from tests.test_admin import catalog  # noqa: F401  (pytest fixture)
from tests.test_favorites import student  # noqa: F401  (pytest fixture)

C = "/api/v1/compare"


def test_guests_cannot_compare(client):
    assert client.get(f"{C}?type=school&ids=1").status_code == 401
    assert client.get(f"{C}/lists").status_code == 401


def test_compare_majors_with_the_same_rows(client, db, catalog, student):  # noqa: F811
    soon = today_jst() + timedelta(days=20)
    catalog.admission.application_end = soon
    catalog.admission.jlpt_min_level = 2
    catalog.admission.eju_required = True
    catalog.event.start_at = now_utc() + timedelta(days=5)
    catalog.event.is_online = True
    second = Major(
        school=catalog.other, code="biz", name_ja="経営学科", field="business", status="published"
    )
    db.session.add_all(
        [
            second,
            # Two routes: one needs the EJU, one doesn't
            Admission(major=second, year=2027, exam_types=["own_exam", "interview"],
                      eju_required=False, jlpt_min_level=3, status="published"),
            Admission(major=second, year=2027, exam_types=["eju"], eju_required=True,
                      jlpt_min_level=2, status="published"),
        ]
    )  # fmt: skip
    db.session.commit()

    body = client.get(f"{C}?type=major&ids={second.id},{catalog.major.id}", headers=student)
    body = body.get_json()

    assert [i["id"] for i in body["items"]] == [second.id, catalog.major.id]  # order kept
    biz, cs = body["items"]
    assert cs["tuition"] == 1_380_000
    assert cs["entrance_fee"] is None  # unknown -> "No data" on the page
    assert cs["exam_types"] == ["eju"]
    assert cs["jlpt_easiest"] == "N2"
    assert cs["eju"] == "required"
    assert cs["next_deadline"] == soon.isoformat()
    assert cs["next_open_campus"]["is_online"] is True
    assert cs["school"]["slug"] == "minato-intl"
    assert biz["exam_types"] == ["eju", "interview", "own_exam"]
    assert biz["jlpt_easiest"] == "N3"  # the easiest level any route accepts
    assert biz["eju"] == "some"
    assert biz["next_open_campus"] is None
    assert body["missing"] == []


def test_compare_schools(client, catalog, student):  # noqa: F811
    body = client.get(
        f"{C}?type=school&ids={catalog.school.id},{catalog.other.id}", headers=student
    ).get_json()

    minato, other = body["items"]
    assert minato["tuition"] == 1_380_000
    assert minato["majors_count"] == 1
    assert minato["exam_types"] == ["eju"]
    assert other["majors_count"] == 0
    assert other["tuition"] is None and other["eju"] is None


def test_at_most_three_and_only_published(client, catalog, student):  # noqa: F811
    assert client.get(f"{C}?type=school&ids=1,2,3,4", headers=student).status_code == 422
    assert client.get(f"{C}?type=school&ids=a,b", headers=student).status_code == 422
    assert client.get(f"{C}?type=planet&ids=1", headers=student).status_code == 422

    body = client.get(
        f"{C}?type=school&ids={catalog.school.id},{catalog.draft.id}", headers=student
    ).get_json()
    assert [i["id"] for i in body["items"]] == [catalog.school.id]
    assert body["missing"] == [catalog.draft.id]


def test_the_selection_is_saved(client, catalog, student):  # noqa: F811
    assert client.get(f"{C}/lists", headers=student).get_json() == {"school": [], "major": []}

    ids = [catalog.other.id, catalog.school.id, catalog.other.id]  # a repeat is dropped
    saved = client.put(f"{C}/lists/school", json={"target_ids": ids}, headers=student)
    assert saved.status_code == 200
    assert saved.get_json()["school"] == [catalog.other.id, catalog.school.id]
    assert client.get(f"{C}/lists", headers=student).get_json()["school"] == [
        catalog.other.id,
        catalog.school.id,
    ]

    client.put(f"{C}/lists/school", json={"target_ids": []}, headers=student)
    assert client.get(f"{C}/lists", headers=student).get_json()["school"] == []


def test_a_fourth_is_blocked(client, catalog, student):  # noqa: F811
    ids = [catalog.school.id, catalog.other.id, 998, 999]
    response = client.put(f"{C}/lists/school", json={"target_ids": ids}, headers=student)

    assert response.status_code == 422
    assert response.get_json()["error"]["code"] == "compare_full"


def test_only_published_things_can_be_saved(client, catalog, student):  # noqa: F811
    response = client.put(
        f"{C}/lists/school", json={"target_ids": [catalog.draft.id]}, headers=student
    )
    assert response.status_code == 404
    assert (
        client.put(f"{C}/lists/planet", json={"target_ids": []}, headers=student).status_code == 404
    )


def test_the_school_logo_comes_with_each_column(db, catalog):  # noqa: F811
    from app.compare import _schools

    catalog.school.emblem_url = "https://example.ac.jp/logo.png"
    db.session.commit()

    item = _schools([catalog.school.id])[catalog.school.id]
    assert item["school"]["emblem_url"] == "https://example.ac.jp/logo.png"
