"""Public catalog API (HLD M2, F2), tested on the sample data from `flask seed`.

Sample schools (see app/seed/sample_data.py):
  minato-intl      university, Tokyo,   IT/business/japanese, EJU, N2 (Japanese: N1)
  naniwa-tech      university, Osaka,   IT/engineering, EJU, N1, cheapest
  shibuya-digital  vocational, Tokyo,   IT/design, no EJU, N2, own exam
  hakata-business  junior college, Fukuoka, IT/business, no EJU, N3
  yokohama-it      DRAFT: must never appear
"""

import pytest

from app.extensions import db as _db
from app.models import School
from app.seed import empty_all_tables, run_seed

PUBLISHED = {"minato-intl", "naniwa-tech", "shibuya-digital", "hakata-business"}


@pytest.fixture(scope="module")
def seeded(app):
    """Sample data, loaded ONCE for this whole file (the tests here only read it).

    Loading it for every test took minutes, because each load talks to Neon many times.
    """
    if not app.config["DATABASE_CONFIGURED"]:
        pytest.skip("TEST_DATABASE_URL is not set")
    with app.app_context():
        empty_all_tables()
        _db.session.commit()
        run_seed()
        yield _db
        _db.session.rollback()
        empty_all_tables()
        _db.session.commit()


def slugs(client, query="") -> list[str]:
    res = client.get(f"/api/v1/schools{query}")
    assert res.status_code == 200, res.get_json()
    return [item["slug"] for item in res.get_json()["items"]]


# ---------- Search ----------


def test_list_shows_only_published_schools(client, seeded):
    body = client.get("/api/v1/schools").get_json()

    assert body["total"] == 4
    assert {i["slug"] for i in body["items"]} == PUBLISHED
    assert set(body) == {"items", "total", "page", "per_page"}


def test_card_has_what_the_design_shows(client, seeded):
    items = client.get("/api/v1/schools").get_json()["items"]
    card = next(i for i in items if i["slug"] == "shibuya-digital")

    assert card["name_ja"] == "渋谷デジタルアーツ専門学校"
    assert card["type"] == "vocational"
    assert card["majors_count"] == 2
    assert card["tuition_min"] == 1_050_000
    assert card["jlpt_easiest"] == "N2"
    assert card["eju_required"] is False
    assert card["next_deadline"] is not None
    assert card["next_open_campus"] is not None  # "Open campus soon" on the card
    assert card["last_verified_at"] is not None  # "Last checked" on the card


@pytest.mark.parametrize(
    ("query", "expected"),
    [
        ("?type=vocational", {"shibuya-digital"}),  # the draft vocational school stays hidden
        ("?type=university&type=junior_college", {"minato-intl", "naniwa-tech", "hakata-business"}),
        ("?prefecture=tokyo", {"minato-intl", "shibuya-digital"}),
        ("?region=kansai", {"naniwa-tech"}),
        ("?region=kyushu&prefecture=osaka", {"hakata-business", "naniwa-tech"}),
        ("?field=design", {"shibuya-digital"}),
        ("?field=it", PUBLISHED),
        ("?tuition_max=1000000", {"naniwa-tech", "hakata-business"}),
        ("?no_eju=true", {"shibuya-digital", "hakata-business"}),
        ("?jlpt=N3", {"hakata-business"}),
        ("?jlpt=N2", {"minato-intl", "shibuya-digital", "hakata-business"}),
        ("?jlpt=N1", PUBLISHED),
        ("?exam_type=own_exam", {"shibuya-digital"}),
        ("?field=it&tuition_max=1000000&no_eju=true", {"hakata-business"}),
    ],
)
def test_filters(client, seeded, query, expected):
    assert set(slugs(client, query)) == expected


@pytest.mark.parametrize(
    ("query", "expected"),
    [
        ("?q=Minato", ["minato-intl"]),
        ("?q=minatto", ["minato-intl"]),  # typo
        ("?q=港国際", ["minato-intl"]),  # Japanese
        ("?q=game", ["shibuya-digital"]),  # a major's name
        ("?q=50%25", []),  # "%" is treated as a normal character
    ],
)
def test_text_search(client, seeded, query, expected):
    assert slugs(client, query) == expected


def test_card_numbers_follow_the_filters(client, seeded):
    """With field=it, Minato's card shows its IT tuition, not the cheaper Japanese course."""
    everything = client.get("/api/v1/schools?q=Minato").get_json()["items"][0]
    it_only = client.get("/api/v1/schools?q=Minato&field=it").get_json()["items"][0]

    assert everything["tuition_min"] == 1_050_000
    assert it_only["tuition_min"] == 1_380_000
    assert it_only["majors_count"] == 1


def test_sort_by_deadline_is_the_default(client, seeded):
    # Sample deadlines: shibuya +25 days, hakata +30, naniwa +35, minato +40
    assert slugs(client) == ["shibuya-digital", "hakata-business", "naniwa-tech", "minato-intl"]


def test_sort_by_tuition(client, seeded):
    assert slugs(client, "?sort=tuition&field=it")[0] == "naniwa-tech"


def test_paging(client, seeded):
    first = client.get("/api/v1/schools?per_page=3").get_json()
    second = client.get("/api/v1/schools?per_page=3&page=2").get_json()
    beyond = client.get("/api/v1/schools?per_page=3&page=9").get_json()

    assert len(first["items"]) == 3 and len(second["items"]) == 1
    assert first["total"] == second["total"] == beyond["total"] == 4
    assert beyond["items"] == []


def test_unknown_filter_value_is_refused(client, seeded):
    res = client.get("/api/v1/schools?type=castle&jlpt=N9&prefecture=atlantis")

    assert res.status_code == 422
    assert {"type", "jlpt", "prefecture"} <= set(res.get_json()["error"]["details"]["query"])


def test_school_without_majors_is_still_listed(client, seeded):
    school = School(
        slug="new-school",
        type="college",
        name_ja="新しい学校",
        ownership="private",
        prefecture="tokyo",
        status="published",
    )
    seeded.session.add(school)
    seeded.session.commit()
    try:
        assert "new-school" in slugs(client)  # no filters: listed
        assert "new-school" not in slugs(client, "?field=it")  # major filter: not listed
    finally:
        # This test added a row; remove it so the other tests see the sample data only.
        seeded.session.delete(school)
        seeded.session.commit()


# ---------- School detail ----------


def test_school_detail_by_slug_and_id(client, seeded):
    by_slug = client.get("/api/v1/schools/minato-intl").get_json()
    by_id = client.get(f"/api/v1/schools/{by_slug['id']}").get_json()

    assert by_slug == by_id
    assert [c["name_en"] for c in by_slug["campuses"]] == ["Shibaura", "Shirokane"]
    assert len(by_slug["majors"]) == 3
    assert by_slug["majors"][0]["campus"]["name_en"] in {"Shibaura", "Shirokane"}
    assert [e["title_en"] for e in by_slug["upcoming_events"]] == [
        "Open Campus for international students"
    ]
    assert [s["slug"] for s in by_slug["scholarships"]] == ["minato-tuition-reduction"]
    assert by_slug["description_en"].endswith("This school does not exist.)")


def test_draft_school_is_not_found(client, seeded):
    res = client.get("/api/v1/schools/yokohama-it")

    assert res.status_code == 404
    assert res.get_json()["error"]["code"] == "not_found"


def test_unknown_school_is_not_found(client, seeded):
    assert client.get("/api/v1/schools/99999").status_code == 404


def test_school_majors(client, seeded):
    majors = client.get("/api/v1/schools/hakata-business/majors").get_json()

    assert {m["code"] for m in majors} == {"business-it", "tourism"}


# ---------- Major detail ----------


def test_major_detail_with_admissions(client, seeded):
    school = client.get("/api/v1/schools/minato-intl").get_json()
    cs = next(m for m in school["majors"] if m["code"] == "computer-science")

    major = client.get(f"/api/v1/majors/{cs['id']}").get_json()

    assert major["name_en"] == "Computer Science"
    assert major["school"]["slug"] == "minato-intl"
    assert major["tuition_yearly"] == 1_380_000
    route = major["admissions"][0]
    assert route["year"] == 2027
    assert route["exam_types"] == ["eju", "documents", "interview"]
    assert route["jlpt_min_level"] == "N2"
    assert route["eju_subjects"] == ["japanese", "science", "math2"]


def test_major_of_a_draft_school_is_not_found(client, seeded):
    draft = seeded.session.query(School).filter_by(slug="yokohama-it").one()

    assert client.get(f"/api/v1/majors/{draft.majors[0].id}").status_code == 404


# ---------- Scholarships ----------


def scholarship_slugs(client, query=""):
    res = client.get(f"/api/v1/scholarships{query}")
    assert res.status_code == 200, res.get_json()
    return [i["slug"] for i in res.get_json()["items"]]


def test_scholarship_list(client, seeded):
    body = client.get("/api/v1/scholarships").get_json()

    assert body["total"] == 6
    card = next(i for i in body["items"] if i["slug"] == "sample-gov-study")
    assert card["amount"] == 48_000 and card["amount_type"] == "monthly"
    assert card["tags_en"] == ["Language school OK", "JLPT N2+"]
    assert card["tags_ja"] == ["日本語学校在学中OK", "JLPT N2以上"]
    assert card["jlpt_min_level"] == "N2"


@pytest.mark.parametrize(
    ("query", "expected"),
    [
        ("?provider_type=school", {"minato-tuition-reduction", "shibuya-first-year"}),
        ("?language_school_ok=true", {"sample-gov-study"}),
        ("?apply_before_entry=true", {"sakura-foundation"}),
        ("?can_combine=true", {"minato-ward", "minato-tuition-reduction"}),
        # 200,000 / year = 16,667 / month, below 45,000
        ("?amount_min=45000", {"sample-gov-study", "sakura-foundation"}),
        ("?q=さくら", {"sakura-foundation"}),
        ("?q=mirai", {"mirai-tech"}),
    ],
)
def test_scholarship_filters(client, seeded, query, expected):
    assert set(scholarship_slugs(client, query)) == expected


def test_scholarships_for_one_school(client, seeded):
    school = client.get("/api/v1/schools/shibuya-digital").get_json()

    assert scholarship_slugs(client, f"?school={school['id']}") == ["shibuya-first-year"]


def test_scholarship_sort_by_amount(client, seeded):
    # Monthly: sakura 50,000 > gov 48,000 > mirai 40,000 > ward 30,000 > shibuya 16,667;
    # the tuition reduction has no monthly amount, so it comes last.
    assert scholarship_slugs(client, "?sort=amount") == [
        "sakura-foundation",
        "sample-gov-study",
        "mirai-tech",
        "minato-ward",
        "shibuya-first-year",
        "minato-tuition-reduction",
    ]


def test_scholarship_detail(client, seeded):
    detail = client.get("/api/v1/scholarships/minato-tuition-reduction").get_json()

    assert detail["amount_type"] == "tuition_reduction"
    assert detail["reduction_rate"] == 30
    assert [s["slug"] for s in detail["schools"]] == ["minato-intl"]
    assert client.get("/api/v1/scholarships/nope").status_code == 404


# ---------- Meta ----------


def test_meta_lists_for_filters(client):
    meta = client.get("/api/v1/meta").get_json()

    assert len(meta["prefectures"]) == 47
    tokyo = next(p for p in meta["prefectures"] if p["code"] == "tokyo")
    assert tokyo == {"code": "tokyo", "name_en": "Tokyo", "name_ja": "東京都", "region": "kanto"}
    assert "kansai" in meta["regions"]
    assert {"it", "business", "design", "japanese"} <= set(meta["fields"])
    assert meta["school_types"] == ["university", "junior_college", "vocational", "college"]
