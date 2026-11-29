import sqlalchemy as sa

from app.models import Admission, Major, OpenCampusEvent, School, User
from app.models.enums import PublishStatus
from app.security import verify_password
from app.seed import DEFAULT_DEMO_PASSWORD, DEMO_ADMIN_EMAIL, DEMO_STUDENT_EMAIL


def run(app, *args, input=None):
    return app.test_cli_runner().invoke(args=list(args), input=input)


def count(db, model) -> int:
    return db.session.scalar(sa.select(sa.func.count()).select_from(model))


def test_seed_fills_an_empty_database(app, db):
    result = run(app, "seed")

    assert result.exit_code == 0, result.output
    assert "Sample data added" in result.output
    assert count(db, School) == 5
    assert count(db, Major) >= 9
    assert count(db, Admission) >= 8
    assert count(db, OpenCampusEvent) == 5


def test_seed_has_one_draft_school(app, db):
    run(app, "seed")

    statuses = db.session.scalars(sa.select(School.status)).all()
    assert statuses.count(PublishStatus.DRAFT) == 1
    assert statuses.count(PublishStatus.PUBLISHED) == 4


def test_seed_creates_demo_accounts(app, db):
    run(app, "seed")

    admin = db.session.scalar(sa.select(User).where(User.email == DEMO_ADMIN_EMAIL))
    student = db.session.scalar(sa.select(User).where(User.email == DEMO_STUDENT_EMAIL))
    assert admin.role == "admin"
    assert student.role == "student"
    assert verify_password(student.password_hash, DEFAULT_DEMO_PASSWORD)
    # The password itself is never stored.
    assert DEFAULT_DEMO_PASSWORD not in student.password_hash


def test_seed_refuses_when_data_exists(app, db):
    run(app, "seed")
    result = run(app, "seed")

    assert result.exit_code != 0
    assert "already has data" in result.output
    assert count(db, School) == 5


def test_seed_reset_starts_fresh(app, db):
    run(app, "seed")
    result = run(app, "seed", "--reset", input="y\n")

    assert result.exit_code == 0, result.output
    assert count(db, School) == 5
    assert count(db, User) == 2


def test_seed_reset_asks_first(app, db):
    run(app, "seed")
    result = run(app, "seed", "--reset", input="n\n")

    assert result.exit_code != 0  # aborted
    assert count(db, School) == 5
