"""Signing in with the Japanese keyboard (IME) on: full-width letters must still work."""

from app.models import User
from app.security import hash_password, verify_password
from tests.test_auth import login, register


def test_full_width_email_and_password_sign_in(client, make_user):
    make_user(email="student@example.com", password="secret-pass-1")

    res = login(
        client,
        email="ＳＴＵＤＥＮＴ＠ｅｘａｍｐｌｅ．ｃｏｍ",
        password="ｓｅｃｒｅｔ－ｐａｓｓ－１",
    )

    assert res.status_code == 200, res.get_json()


def test_a_wrong_password_is_still_wrong(client, make_user):
    make_user(email="student@example.com", password="secret-pass-1")

    assert login(client, password="ｓｅｃｒｅｔ－ｐａｓｓ－２").status_code == 401


def test_full_width_sign_up_is_saved_in_normal_letters(client, db):
    res = register(
        client, email="ｎｅｗ＠ｅｘａｍｐｌｅ．ｃｏｍ", password="ｓｅｃｒｅｔ－ｐａｓｓ－１"
    )

    assert res.status_code == 201, res.get_json()
    assert db.session.query(User).one().email == "new@example.com"
    assert login(client, email="new@example.com", password="secret-pass-1").status_code == 200


def test_passwords_saved_before_still_work():
    # A hash made from exactly what was typed (before this change), full-width included
    from argon2 import PasswordHasher

    old_hash = PasswordHasher().hash("ｐａｓｓ１２３４")
    assert verify_password(old_hash, "ｐａｓｓ１２３４")
    assert verify_password(hash_password("ｐａｓｓ１２３４"), "pass1234")
