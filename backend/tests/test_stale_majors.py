"""flask remove-stale-majors: majors that are no longer in the real-data CSV."""

import sqlalchemy as sa

from app.models import (
    Admission,
    AuditLog,
    ChangeProposal,
    Comment,
    CompareList,
    Favorite,
    Major,
    School,
)


def school(slug, **extra):
    return School(
        slug=slug,
        type="vocational",
        name_ja=f"{slug}の学校",
        ownership="private",
        prefecture="tokyo",
        status="published",
        **extra,
    )


def major(owner, code, **extra):
    return Major(
        school=owner, code=code, name_ja=f"{code}科", field="design", status="published", **extra
    )


def write_csv(tmp_path, rows):
    path = tmp_path / "majors.csv"
    lines = ["﻿school_slug,code,name_ja"] + [f"{s},{c},x" for s, c in rows]
    path.write_text("\n".join(lines) + "\n", encoding="utf-8")
    return str(path)


def run(app, csv_path, *args, input=None):
    return app.test_cli_runner().invoke(
        args=["remove-stale-majors", "--csv", csv_path, *args], input=input
    )


def codes(db):
    db.session.expire_all()
    return sorted(db.session.scalars(sa.select(Major.code)))


def test_removes_majors_missing_from_the_csv(app, db, tmp_path, make_user):
    bunka = school("bunka-fashion")
    old = major(bunka, "fashion", name_en="Fashion")
    db.session.add_all([bunka, old, major(bunka, "fukusou")])
    db.session.flush()
    route = Admission(major=old, year=2027, name_ja="留学生入試", status="published")
    db.session.add(route)
    db.session.flush()
    for table, target in [("majors", old.id), ("admissions", route.id)]:
        db.session.add(
            ChangeProposal(
                target_table=table,
                target_id=target,
                field="name_ja",
                old_value="a",
                new_value="b",
                source="csv",
                change_set_id="s1",
            )
        )
    db.session.commit()
    csv_path = write_csv(tmp_path, [("bunka-fashion", "fukusou")])

    result = run(app, csv_path, input="yes\n")

    assert result.exit_code == 0, result.output
    assert "#1 fashion: fashion科 / Fashion [published, 1 admission routes]  -> remove" in (
        result.output
    )
    assert "Removed 1 majors." in result.output
    assert codes(db) == ["fukusou"]
    assert db.session.scalar(sa.select(sa.func.count()).select_from(Admission)) == 0
    assert db.session.scalar(sa.select(sa.func.count()).select_from(ChangeProposal)) == 0
    log = db.session.scalar(sa.select(AuditLog))
    assert log.action == "major.remove_stale"
    assert log.details["code"] == "fashion"
    assert log.details["admissions_removed"] == 1


def test_asks_first_and_does_nothing_without_yes(app, db, tmp_path):
    bunka = school("bunka-fashion")
    db.session.add_all([bunka, major(bunka, "fashion"), major(bunka, "fukusou")])
    db.session.commit()
    csv_path = write_csv(tmp_path, [("bunka-fashion", "fukusou")])

    result = run(app, csv_path, input="\n")

    assert result.exit_code == 0, result.output
    assert "Nothing removed." in result.output
    assert codes(db) == ["fashion", "fukusou"]


def test_keeps_majors_that_students_use(app, db, tmp_path, make_user):
    student = make_user()
    bunka = school("bunka-fashion")
    faved, compared, commented = (major(bunka, c) for c in ("faved", "compared", "commented"))
    db.session.add_all([bunka, faved, compared, commented])
    db.session.flush()
    db.session.add_all(
        [
            Favorite(user_id=student.id, target_type="major", target_id=faved.id),
            CompareList(user_id=student.id, target_type="major", target_ids=[compared.id]),
            Comment(user_id=student.id, target_type="major", target_id=commented.id, body="Nice"),
        ]
    )
    db.session.commit()
    csv_path = write_csv(tmp_path, [("bunka-fashion", "other")])

    result = run(app, csv_path, "--yes")

    assert result.exit_code == 0, result.output
    assert "KEPT, in use: 1 favorites" in result.output
    assert "KEPT, in use: 1 compare lists" in result.output
    assert "KEPT, in use: 1 comments" in result.output
    assert "3 kept because students use them" in result.output
    assert codes(db) == ["commented", "compared", "faved"]


def test_ignores_schools_that_are_not_in_the_csv(app, db, tmp_path):
    sample, real = school("minato-intl"), school("bunka-fashion")
    db.session.add_all([sample, real, major(sample, "web"), major(real, "fukusou")])
    db.session.commit()
    csv_path = write_csv(tmp_path, [("bunka-fashion", "fukusou")])

    result = run(app, csv_path, "--yes")

    assert result.exit_code == 0, result.output
    assert "Nothing to do" in result.output
    assert codes(db) == ["fukusou", "web"]
