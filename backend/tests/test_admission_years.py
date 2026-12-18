"""Students see the current admission year and the one before; older routes are removed.

Years are worked out from today, so these tests keep working in later years.
"""

from datetime import date

import sqlalchemy as sa

from app.admission_years import current_admission_year, remove_old_routes
from app.compare import _majors
from app.models import Admission, AuditLog, ChangeProposal, JobRun, Major, School

NOW = current_admission_year()  # e.g. 2027 in December 2026


def test_the_admission_year_changes_in_april():
    assert current_admission_year(date(2026, 12, 18)) == 2027
    assert current_admission_year(date(2027, 3, 31)) == 2027  # still applying for April 2027
    assert current_admission_year(date(2027, 4, 1)) == 2028


def major_with_routes(db, years):
    school = School(
        slug="kindai",
        type="university",
        name_ja="近畿大学",
        ownership="private",
        prefecture="osaka",
        status="published",
    )
    major = Major(
        school=school, code="econ", name_ja="経済学科", field="economics", status="published"
    )
    for year in years:
        major.admissions.append(Admission(year=year, name_ja=f"{year}年度入試", status="published"))
    db.session.add(major)
    db.session.commit()
    return major


def test_students_see_only_this_year_and_last_year(client, db):
    major = major_with_routes(db, [NOW, NOW - 1, NOW - 2, NOW - 3])

    routes = client.get(f"/api/v1/majors/{major.id}").get_json()["admissions"]

    assert [r["year"] for r in routes] == [NOW, NOW - 1]
    assert _majors([major.id])[major.id]["exam_types"] == []  # compare uses the same rule


def test_old_routes_are_removed_with_their_pending_changes(db):
    major = major_with_routes(db, [NOW, NOW - 1, NOW - 2])
    old = next(a for a in major.admissions if a.year == NOW - 2)
    db.session.add(
        ChangeProposal(
            change_set_id="s1",
            target_table="admissions",
            target_id=old.id,
            field="name_ja",
            old_value="a",
            new_value="b",
            source="crawler",
        )
    )
    db.session.commit()

    assert remove_old_routes() == 1

    db.session.expire_all()
    assert sorted(db.session.scalars(sa.select(Admission.year))) == [NOW - 1, NOW]
    assert db.session.scalar(sa.select(sa.func.count()).select_from(ChangeProposal)) == 0
    log = db.session.scalar(sa.select(AuditLog))
    assert (log.action, log.details["year"]) == ("admission.remove_old", NOW - 2)
    assert remove_old_routes() == 0  # nothing left to do


def test_the_nightly_job_removes_them(app, client, db, monkeypatch):
    major_with_routes(db, [NOW, NOW - 2, NOW - 3])
    monkeypatch.setitem(app.config, "JOB_SECRET", "s" * 40)

    response = client.post("/internal/jobs/daily-reminders", headers={"X-Job-Secret": "s" * 40})

    assert response.status_code == 200
    assert db.session.scalar(sa.select(sa.func.count()).select_from(Admission)) == 1
    message = db.session.scalar(sa.select(JobRun.message))
    assert message == "0 users emailed, 0 reminders, 2 old admission routes removed"
