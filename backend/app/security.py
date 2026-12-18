"""Password hashing with argon2 (HLD §10).

We never store a password itself, only a "hash": a one-way scrambled version.
At sign-in we hash what the user typed and compare. Even someone who reads the
database cannot get the passwords back.

Full-width letters: with the Japanese keyboard (IME) on, "pass1234" can come in as
"ｐａｓｓ１２３４". It looks the same, so we turn full-width letters and digits into
normal ones (Unicode NFKC) before hashing. Sign-in tries what was typed first, then
the normal form, so passwords saved before this change keep working.
"""

import unicodedata

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError

MIN_PASSWORD_LENGTH = 8

_hasher = PasswordHasher()


def normalize_text(text: str) -> str:
    """Full-width letters, digits and symbols -> normal ones ("ｄｅｍｏ" -> "demo")."""
    return unicodedata.normalize("NFKC", text)


def hash_password(password: str) -> str:
    return _hasher.hash(normalize_text(password))


def _matches(password_hash: str, password: str) -> bool:
    try:
        return _hasher.verify(password_hash, password)
    except (VerificationError, InvalidHashError):
        return False


def verify_password(password_hash: str, password: str) -> bool:
    if _matches(password_hash, password):
        return True
    normal = normalize_text(password)
    return normal != password and _matches(password_hash, normal)
