import sqlalchemy as sa

from app.models import User
from app.security import verify_password


def create_admin(app, email, password="secret-pass-1", name="Hset"):
    return app.test_cli_runner().invoke(
        args=["create-admin", "--email", email, "--name", name, "--password", password]
    )


def get_user(db, email):
    return db.session.scalar(sa.select(User).where(User.email == email))


def test_create_admin(app, db):
    result = create_admin(app, "Admin@NxtStep.dev")

    assert result.exit_code == 0, result.output
    user = get_user(db, "admin@nxtstep.dev")  # saved in lower case
    assert user.role == "admin"
    assert user.email_verified is True
    assert verify_password(user.password_hash, "secret-pass-1")


def test_create_admin_promotes_existing_student(app, db):
    db.session.add(User(email="student@nxtstep.dev", password_hash="x", display_name="S"))
    db.session.commit()

    result = create_admin(app, "student@nxtstep.dev")

    assert result.exit_code == 0, result.output
    assert "is now an admin" in result.output
    db.session.expire_all()
    assert get_user(db, "student@nxtstep.dev").role == "admin"


def test_create_admin_rejects_short_password(app, db):
    result = create_admin(app, "admin@nxtstep.dev", password="short")

    assert result.exit_code != 0
    assert get_user(db, "admin@nxtstep.dev") is None


def test_create_admin_rejects_bad_email(app, db):
    result = create_admin(app, "not-an-email")

    assert result.exit_code != 0
