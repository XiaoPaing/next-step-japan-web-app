from app.prefectures import PREFECTURE_CODES, PREFECTURES
from app.security import hash_password, verify_password


def test_password_hash_and_verify():
    hashed = hash_password("correct horse")

    assert hashed != "correct horse"
    assert hashed.startswith("$argon2")
    assert verify_password(hashed, "correct horse")
    assert not verify_password(hashed, "wrong horse")


def test_same_password_gives_different_hashes():
    # A random "salt" is added each time, so equal passwords don't look equal.
    assert hash_password("same") != hash_password("same")


def test_verify_handles_garbage_hash():
    assert verify_password("not-a-hash", "anything") is False


def test_47_prefectures():
    assert len(PREFECTURES) == 47
    assert len(PREFECTURE_CODES) == 47
    assert {"tokyo", "osaka", "fukuoka", "hokkaido", "okinawa"} <= PREFECTURE_CODES
