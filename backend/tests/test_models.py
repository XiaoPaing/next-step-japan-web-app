"""Database schema tests: tables, defaults and the rules the database enforces.

These need TEST_DATABASE_URL (see conftest.py). They are skipped without it.
"""

from datetime import UTC, date, datetime

import pytest
import sqlalchemy as sa
from sqlalchemy.exc import IntegrityError, StatementError

from app.models import (
    Admission,
    Campus,
    Comment,
    CompareList,
    Favorite,
    Major,
    NotificationSettings,
    OpenCampusEvent,
    Scholarship,
    School,
    User,
)
from app.models.enums import PublishStatus


def make_user(db, email="student@example.com", **kw):
    user = User(email=email, password_hash="x", display_name="Test", **kw)
    db.session.add(user)
    db.session.flush()
    return user


def make_school(db, **kw):
    values = dict(
        slug="waseda",
        type="university",
        name_ja="早稲田大学",
        name_en="Waseda University",
        ownership="private",
        prefecture="tokyo",
    )
    values.update(kw)
    school = School(**values)
    db.session.add(school)
    db.session.flush()
    return school


def expect_db_error(db, fn):
    """The database must refuse this change."""
    with pytest.raises((IntegrityError, StatementError)):
        fn()
        db.session.flush()
    db.session.rollback()


# ---------- Catalog ----------


def test_full_school_with_children(db):
    school = make_school(db)
    campus = Campus(school=school, name_ja="早稲田キャンパス", name_en="Waseda")
    major = Major(
        school=school,
        code="pse",
        campus=campus,
        name_ja="政治経済学部",
        name_en="Political Science and Economics",
        field="business",
        tuition_yearly=1_200_000,
        entrance_fee=200_000,
    )
    admission = Admission(
        major=major,
        year=2027,
        exam_types=["eju", "documents", "interview"],
        eju_required=True,
        eju_subjects=["japanese", "math1"],
        jlpt_min_level=2,
        application_start=date(2026, 11, 1),
        application_end=date(2026, 12, 15),
    )
    event = OpenCampusEvent(
        school=school,
        title_ja="留学生向けオープンキャンパス",
        start_at=datetime(2026, 12, 12, 1, 0, tzinfo=UTC),
    )
    scholarship = Scholarship(
        slug="mext-honors",
        name_ja="文部科学省外国人留学生学習奨励費",
        provider_ja="JASSO",
        provider_type="government",
        amount_type="monthly",
        amount=48_000,
        schools=[school],
    )
    db.session.add_all([campus, major, admission, event, scholarship])
    db.session.commit()

    loaded = db.session.get(School, school.id)
    assert [c.name_en for c in loaded.campuses] == ["Waseda"]
    assert loaded.majors[0].admissions[0].exam_types == ["eju", "documents", "interview"]
    assert loaded.majors[0].campus.name_en == "Waseda"
    assert loaded.events[0].title_ja == "留学生向けオープンキャンパス"
    assert loaded.scholarships[0].amount == 48_000
    # New records start as drafts, hidden from students.
    assert loaded.status == PublishStatus.DRAFT
    assert loaded.created_at is not None


def test_deleting_school_deletes_its_majors_and_events(db):
    school = make_school(db)
    db.session.add(Major(school=school, code="law", name_ja="法学部", field="law"))
    db.session.add(OpenCampusEvent(school=school, title_ja="OC", start_at=datetime.now(UTC)))
    db.session.commit()

    db.session.delete(school)
    db.session.commit()

    assert db.session.scalar(sa.select(sa.func.count()).select_from(Major)) == 0
    assert db.session.scalar(sa.select(sa.func.count()).select_from(OpenCampusEvent)) == 0


def test_unknown_school_type_is_refused(db):
    expect_db_error(db, lambda: make_school(db, type="kindergarten"))


def test_unknown_exam_type_is_refused(db):
    major = Major(school=make_school(db), code="law", name_ja="法学部", field="law")
    db.session.add(major)
    db.session.flush()
    expect_db_error(
        db, lambda: db.session.add(Admission(major=major, year=2027, exam_types=["karaoke"]))
    )


def test_application_end_before_start_is_refused(db):
    major = Major(school=make_school(db), code="law", name_ja="法学部", field="law")
    db.session.add(major)
    db.session.flush()
    bad = Admission(
        major=major,
        year=2027,
        application_start=date(2026, 12, 15),
        application_end=date(2026, 12, 1),
    )
    expect_db_error(db, lambda: db.session.add(bad))


def test_fuzzy_name_search_finds_typos(db):
    make_school(db)
    make_school(
        db, slug="osaka-u", name_ja="大阪大学", name_en="Osaka University", prefecture="osaka"
    )
    db.session.commit()

    # "%" is pg_trgm's "similar to" operator.
    found = db.session.scalars(
        sa.select(School.name_en).where(School.name_en.op("%")("Wasada Univercity"))
    ).all()
    assert found == ["Waseda University"]


# ---------- Users and activity ----------


def test_user_defaults(db):
    user = make_user(db)
    db.session.add(NotificationSettings(user=user))
    db.session.commit()

    assert user.role == "student"
    assert user.preferred_lang == "en"
    assert user.email_verified is False
    assert user.notification_settings.remind_open_campus_days == [7, 1]


def test_email_must_be_unique(db):
    make_user(db)
    expect_db_error(db, lambda: make_user(db))


def test_same_favorite_twice_is_refused(db):
    user = make_user(db)
    db.session.add(Favorite(user_id=user.id, target_type="school", target_id=1))
    db.session.flush()
    expect_db_error(
        db, lambda: db.session.add(Favorite(user_id=user.id, target_type="school", target_id=1))
    )


def test_compare_allows_at_most_3(db):
    user = make_user(db)
    db.session.add(CompareList(user_id=user.id, target_type="major", target_ids=[1, 2, 3]))
    db.session.flush()

    expect_db_error(
        db,
        lambda: db.session.add(
            CompareList(user_id=user.id, target_type="school", target_ids=[1, 2, 3, 4])
        ),
    )


def test_comment_longer_than_1000_chars_is_refused(db):
    user = make_user(db)
    expect_db_error(
        db,
        lambda: db.session.add(
            Comment(user_id=user.id, target_type="school", target_id=1, body="あ" * 1001)
        ),
    )


def test_deleting_user_removes_favorites_but_keeps_comments(db):
    user = make_user(db)
    db.session.add(Favorite(user_id=user.id, target_type="school", target_id=1))
    db.session.add(Comment(user_id=user.id, target_type="school", target_id=1, body="Nice"))
    db.session.commit()

    db.session.delete(user)
    db.session.commit()

    assert db.session.scalar(sa.select(sa.func.count()).select_from(Favorite)) == 0
    comment = db.session.scalars(sa.select(Comment)).one()
    assert comment.user_id is None  # kept, now anonymous


def test_school_slug_must_be_unique(db):
    make_school(db)
    expect_db_error(db, lambda: make_school(db, name_ja="別の大学"))


def test_major_code_is_unique_within_a_school(db):
    first = make_school(db)
    second = make_school(db, slug="osaka-u", name_ja="大阪大学")
    db.session.add(Major(school=first, code="law", name_ja="法学部", field="law"))
    db.session.add(Major(school=second, code="law", name_ja="法学部", field="law"))
    db.session.flush()  # same code in different schools is fine

    expect_db_error(
        db, lambda: db.session.add(Major(school=first, code="law", name_ja="法学部2", field="law"))
    )


def test_unknown_eju_subject_is_refused(db):
    major = Major(school=make_school(db), code="law", name_ja="法学部", field="law")
    db.session.add(major)
    db.session.flush()
    expect_db_error(
        db,
        lambda: db.session.add(
            Admission(major=major, year=2027, eju_subjects=["Japanese as a Foreign Language"])
        ),
    )
