"""Password hashing with argon2 (HLD §10).

We never store a password itself, only a "hash": a one-way scrambled version.
At sign-in we hash what the user typed and compare. Even someone who reads the
database cannot get the passwords back.
"""

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError

MIN_PASSWORD_LENGTH = 8

_hasher = PasswordHasher()


def hash_password(password: str) -> str:
    return _hasher.hash(password)


def verify_password(password_hash: str, password: str) -> bool:
    try:
        return _hasher.verify(password_hash, password)
    except (VerificationError, InvalidHashError):
        return False
