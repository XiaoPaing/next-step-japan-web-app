"""CSV import (HLD M8 + flow F7): every row checked, new -> draft, published ->
proposals (source csv), bad rows listed, previews save nothing."""

import csv
import io
from datetime import UTC, datetime
from pathlib import Path

import sqlalchemy as sa

from app.imports.columns import COLUMNS
from app.models import Admission, Campus, ChangeProposal, ImportJob, Major, OpenCampusEvent, School
from tests.test_admin import A, admin, catalog  # noqa: F401  (pytest fixtures)
from tests.test_auth import bearer, login

TEMPLATES = Path(__file__).resolve().parents[2] / "data" / "templates"


def make_csv(kind: str, rows: list[dict], columns: list[str] | None = None) -> str:
    columns = columns or [c.name for c in COLUMNS[kind]]
    out = io.StringIO()
    writer = csv.DictWriter(out, fieldnames=columns, extrasaction="ignore")
    writer.writeheader()
    writer.writerows(rows)
    return out.getvalue()


def upload(client, headers, kind, text, dry_run=False, encoding="utf-8-sig", filename="data.csv"):
    return client.post(
        f"{A}/imports",
        data={
            "kind": kind,
            "dry_run": "true" if dry_run else "false",
            "file": (io.BytesIO(text.encode(encoding)), filename),
        },
        headers=headers,
        content_type="multipart/form-data",
    )


def school_row(**overrides):
    return {
        "slug": "new-school",
        "type": "vocational",
        "name_ja": "新しい学校",
        "name_en": "New School",
        "ownership": "private",
        "prefecture": "fukuoka",
        "has_dormitory": "yes",
        **overrides,
    }


def proposals(db):
    return db.session.scalars(sa.select(ChangeProposal).order_by(ChangeProposal.id)).all()


# ---------- Templates ----------


def test_template_files_match_the_importer():
    """data/templates/*.csv must have exactly the importer's columns, in order."""
    for kind, cols in COLUMNS.items():
        with (TEMPLATES / f"{kind}.csv").open(encoding="utf-8-sig", newline="") as f:
            header = next(csv.reader(f))
        assert header == [c.name for c in cols], kind


def test_columns_endpoint(client, admin, catalog):  # noqa: F811
    body = client.get(f"{A}/imports/columns", headers=admin).get_json()

    assert [c["name"] for c in body["schools"]][:3] == ["slug", "type", "name_ja"]
    assert {"name": "start_at", "required": True} in body["open_campus_events"]


# ---------- Schools: new, changed, unchanged ----------


def test_import_schools(client, admin, db, catalog):  # noqa: F811
    text = make_csv(
        "schools",
        [
            school_row(),  # new -> draft
            school_row(
                slug="minato-intl",
                name_ja="港国際大学",
                name_en="Minato International University",
                type="university",
                prefecture="tokyo",
                has_dormitory="",
            ),  # published -> proposal
            school_row(
                slug="draft-school",
                name_ja="下書きの学校",
                name_en="",
                type="college",
                prefecture="tokyo",
                has_dormitory="",
            ),  # same as now -> unchanged
        ],
    )

    res = upload(client, admin, "schools", text)

    body = res.get_json()
    assert res.status_code == 200, body
    assert (body["created"], body["proposed"], body["unchanged"], body["failed"]) == (1, 1, 1, 0)
    new = db.session.scalar(sa.select(School).where(School.slug == "new-school"))
    assert new.status == "draft" and new.has_dormitory is True
    # The published school is not changed: a proposal from the CSV waits for review.
    db.session.expire_all()
    assert db.session.get(School, catalog.school.id).name_en == "Minato"
    (p,) = proposals(db)
    assert (p.field, p.new_value, p.source, p.import_job_id) == (
        "name_en",
        "Minato International University",
        "csv",
        body["job_id"],
    )
    job = db.session.get(ImportJob, body["job_id"])
    assert (job.status, job.rows_ok, job.rows_failed, job.target_table) == (
        "succeeded",
        3,
        0,
        "schools",
    )


def test_a_preview_saves_nothing(client, admin, db, catalog):  # noqa: F811
    res = upload(client, admin, "schools", make_csv("schools", [school_row()]), dry_run=True)

    assert res.get_json()["created"] == 1
    assert res.get_json()["dry_run"] is True
    assert db.session.scalar(sa.select(School).where(School.slug == "new-school")) is None
    assert db.session.scalar(sa.select(sa.func.count()).select_from(ImportJob)) == 0


def test_bad_rows_are_listed_and_good_rows_still_imported(client, admin, db, catalog):  # noqa: F811
    text = make_csv(
        "schools",
        [
            school_row(slug="good-one"),
            school_row(slug="bad-one", prefecture="atlantis", has_dormitory="maybe"),
            school_row(slug="Bad Slug!"),
        ],
    )

    body = upload(client, admin, "schools", text).get_json()

    assert (body["created"], body["failed"]) == (1, 2)
    errors = {(e["row"], e["column"]) for e in body["errors"]}
    assert (3, "has_dormitory") in errors  # line 3 in Excel (line 1 = column names)
    assert (4, "slug") in errors
    assert db.session.scalar(sa.select(School).where(School.slug == "good-one")) is not None


def test_an_empty_cell_never_clears_a_value(client, admin, db, catalog):  # noqa: F811
    catalog.draft.name_en = "Draft School"
    db.session.commit()
    text = make_csv(
        "schools",
        [
            school_row(
                slug="draft-school",
                name_ja="下書きの学校",
                name_en="",
                city_ja="渋谷区",
                type="college",
                prefecture="tokyo",
                has_dormitory="",
            )
        ],
    )

    body = upload(client, admin, "schools", text).get_json()

    assert body["updated"] == 1  # a draft: changed directly
    db.session.expire_all()
    school = db.session.get(School, catalog.draft.id)
    assert (school.name_en, school.city_ja) == ("Draft School", "渋谷区")


def test_slug_already_used_is_a_row_error(client, admin, db, catalog):  # noqa: F811
    # Two rows for one new school: the second just updates the draft from the first.
    body = upload(
        client,
        admin,
        "schools",
        make_csv("schools", [school_row(), school_row(name_en="New name")]),
    ).get_json()

    assert (body["created"], body["updated"], body["failed"]) == (1, 1, 0)


# ---------- The file itself ----------


def test_wrong_columns_are_refused(client, admin, catalog):  # noqa: F811
    text = make_csv("schools", [school_row()], columns=["slug", "name_ja", "colour"])

    res = upload(client, admin, "schools", text)

    assert res.status_code == 422
    error = res.get_json()["error"]
    assert error["code"] == "csv_header"
    assert "type" in error["details"]["missing"] and error["details"]["unknown"] == ["colour"]


def test_japanese_excel_files_work(client, admin, db, catalog):  # noqa: F811
    body = upload(
        client, admin, "schools", make_csv("schools", [school_row()]), encoding="cp932"
    ).get_json()

    assert body["created"] == 1
    assert (
        db.session.scalar(sa.select(School.name_ja).where(School.slug == "new-school"))
        == "新しい学校"
    )


def test_file_checks(client, admin, catalog):  # noqa: F811
    assert (
        upload(client, admin, "schools", "slug\n", filename="data.xlsx").get_json()["error"]["code"]
        == "csv_type"
    )
    assert upload(client, admin, "schools", "   ").get_json()["error"]["code"] == "csv_empty"
    huge = "slug\n" + "x" * (5 * 1024 * 1024 + 10)
    assert upload(client, admin, "schools", huge).status_code == 413


def test_students_cannot_import(client, make_user, catalog):  # noqa: F811
    make_user(email="student@example.com")
    student = bearer(login(client).get_json()["access_token"])

    assert (
        upload(client, student, "schools", make_csv("schools", [school_row()])).status_code == 403
    )


# ---------- Linked files ----------


def test_campuses_are_created_and_updated_directly(client, admin, db, catalog):  # noqa: F811
    text = make_csv(
        "campuses",
        [
            {"school_slug": "minato-intl", "name_ja": "白金キャンパス", "name_en": "Shirokane"},
            {
                "school_slug": "minato-intl",
                "name_ja": "芝浦キャンパス",
                "address_ja": "東京都港区芝浦1-2-3",
            },
        ],
    )

    body = upload(client, admin, "campuses", text).get_json()

    assert (body["created"], body["updated"]) == (1, 1)
    names = db.session.scalars(
        sa.select(Campus.name_en).where(Campus.school_id == catalog.school.id).order_by(Campus.id)
    ).all()
    assert names == ["Shibaura", "Shirokane"]


def test_majors_link_to_school_and_campus(client, admin, db, catalog):  # noqa: F811
    text = make_csv(
        "majors",
        [
            {
                "school_slug": "minato-intl",
                "code": "law",
                "campus_name_ja": "芝浦キャンパス",
                "name_ja": "法学科",
                "field": "law",
                "tuition_yearly": "1,200,000",
            },
            {"school_slug": "nowhere", "code": "x", "name_ja": "X", "field": "it"},
            {
                "school_slug": "minato-intl",
                "code": "y",
                "campus_name_ja": "月キャンパス",
                "name_ja": "Y",
                "field": "it",
            },
        ],
    )

    body = upload(client, admin, "majors", text).get_json()

    assert (body["created"], body["failed"]) == (1, 2)
    assert {e["column"] for e in body["errors"]} == {"school_slug", "campus_name_ja"}
    law = db.session.scalar(sa.select(Major).where(Major.code == "law"))
    assert (law.campus_id, law.tuition_yearly, law.status) == (
        catalog.campus.id,
        1_200_000,
        "draft",
    )


def test_admissions_read_lists_codes_and_dates(client, admin, db, catalog):  # noqa: F811
    text = make_csv(
        "admissions",
        [
            {
                "school_slug": "minato-intl",
                "major_code": "cs",
                "year": "2028",
                "name_ja": "一般入試",
                "exam_types": "eju;documents",
                "eju_required": "はい",
                "eju_subjects": "japanese;math2",
                "jlpt_min_level": "n2",
                "application_start": "2027/12/1",
                "application_end": "2028-01-10",
            },
            {
                "school_slug": "minato-intl",
                "major_code": "cs",
                "year": "2028",
                "name_ja": "推薦",
                "eju_subjects": "Japanese as a Foreign Language",
            },
        ],
    )

    body = upload(client, admin, "admissions", text).get_json()

    assert (body["created"], body["failed"]) == (1, 1)
    assert body["errors"][0]["column"] == "eju_subjects"
    route = db.session.scalar(sa.select(Admission).where(Admission.year == 2028))
    assert route.exam_types == ["eju", "documents"]
    assert route.eju_subjects == ["japanese", "math2"]
    assert (route.eju_required, route.jlpt_min_level) == (True, 2)
    assert str(route.application_start) == "2027-12-01"


def test_published_admission_change_goes_to_review(client, admin, db, catalog):  # noqa: F811
    text = make_csv(
        "admissions",
        [
            {
                "school_slug": "minato-intl",
                "major_code": "cs",
                "year": "2027",
                "jlpt_min_level": "N3",
            }
        ],
    )

    body = upload(client, admin, "admissions", text).get_json()

    assert body["proposed"] == 1
    assert [(p.field, p.new_value) for p in proposals(db)] == [("jlpt_min_level", "N3")]


def test_events_use_japan_time_and_match_by_title_and_start(client, admin, db, catalog):  # noqa: F811
    row = {
        "school_slug": "minato-intl",
        "title_ja": "体験入学",
        "start_at": "2026-12-20 10:00",
        "end_at": "2026-12-20 15:00",
    }
    upload(client, admin, "open_campus_events", make_csv("open_campus_events", [row]))

    again = upload(
        client,
        admin,
        "open_campus_events",
        make_csv("open_campus_events", [{**row, "place_ja": "本館"}]),
    ).get_json()

    assert again["updated"] == 1  # same title + start = same event
    event = db.session.scalar(
        sa.select(OpenCampusEvent).where(OpenCampusEvent.title_ja == "体験入学")
    )
    assert event.start_at.astimezone(UTC) == datetime(2026, 12, 20, 1, 0, tzinfo=UTC)
    assert event.place_ja == "本館"


def test_scholarships_link_schools(client, admin, db, catalog):  # noqa: F811
    text = make_csv(
        "scholarships",
        [
            {
                "slug": "city-aid",
                "name_ja": "市の奨学金",
                "provider_ja": "市",
                "provider_type": "local_government",
                "amount_type": "monthly",
                "amount": "30000",
                "school_slugs": "minato-intl;other-school",
                "tags_ja": "在住者",
                "tags_en": "Residents",
            }
        ],
    )

    body = upload(client, admin, "scholarships", text).get_json()

    assert body["created"] == 1
    detail = client.get(f"{A}/scholarships?q=city", headers=admin).get_json()["items"][0]
    full = client.get(f"{A}/scholarships/{detail['id']}", headers=admin).get_json()
    assert sorted(full["school_ids"]) == sorted([catalog.school.id, catalog.other.id])
    assert full["tags_ja"] == ["在住者"]


def test_import_history(client, admin, db, catalog):  # noqa: F811
    upload(
        client,
        admin,
        "schools",
        make_csv("schools", [school_row(), school_row(slug="Bad!")]),
        filename="schools-2027.csv",
    )

    (job,) = client.get(f"{A}/imports", headers=admin).get_json()
    assert (job["filename"], job["rows_ok"], job["rows_failed"]) == ("schools-2027.csv", 1, 1)
    detail = client.get(f"{A}/imports/{job['id']}", headers=admin).get_json()
    assert detail["error_log"][0]["column"] == "slug"


REAL_DATA = TEMPLATES.parent / "real"


def test_the_real_school_data_imports_cleanly(client, db, admin):  # noqa: F811
    """data/real/*.csv (step 1.12) stays importable while the team edits it."""
    for kind in [
        "schools",
        "campuses",
        "majors",
        "scholarships",
        "admissions",
        "open_campus_events",
    ]:
        path = REAL_DATA / f"{kind}.csv"
        if not path.exists():  # admissions and events are added by the team
            continue
        text = path.read_text(encoding="utf-8-sig")
        body = upload(client, admin, kind, text, filename=path.name).get_json()
        assert body["errors"] == [], f"{path.name}: {body['errors'][:5]}"

    assert db.session.scalar(sa.select(sa.func.count()).select_from(School)) >= 25
    slugs = set(db.session.scalars(sa.select(School.slug)))
    assert {"tokyo-univ-technology", "nihon-kogakuin"} <= slugs  # the team's own schools
