"""Sign-in tokens and email-link tokens.

Two kinds of sign-in tokens (JWT):
  access token   15 minutes. Sent with every request in the "Authorization" header.
  refresh token  7 days. Kept in an HttpOnly cookie. Used only to get a new access
                 token. Every refresh token is saved in the refresh_tokens table, so
                 sign-out (or a password reset) can cancel it.

Each time the refresh token is used, it is replaced by a new one ("rotation").
If an old, already-replaced token is used again, someone may have stolen it, so
all of that user's sessions are cancelled.

Email-link tokens (verify email, reset password) are signed with SECRET_KEY by
itsdangerous: nobody can make or change one without the secret.
"""

from datetime import UTC, datetime

import sqlalchemy as sa
from flask import current_app
from flask_jwt_extended import create_access_token, create_refresh_token, decode_token
from itsdangerous import BadSignature, SignatureExpired, URLSafeTimedSerializer

from app.extensions import db
from app.models import RefreshToken, User

# ---------- Sign-in tokens ----------


def issue_tokens(user: User) -> tuple[str, str]:
    """Make a new access token + refresh token pair, and remember the refresh token."""
    claims = {"role": user.role.value}
    access = create_access_token(identity=str(user.id), additional_claims=claims)
    refresh = create_refresh_token(identity=str(user.id))
    decoded = decode_token(refresh)
    db.session.add(
        RefreshToken(
            user_id=user.id,
            jti=decoded["jti"],
            expires_at=datetime.fromtimestamp(decoded["exp"], UTC),
        )
    )
    return access, refresh


def find_refresh_token(jti: str) -> RefreshToken | None:
    return db.session.scalar(sa.select(RefreshToken).where(RefreshToken.jti == jti))


def revoke_refresh_token(jti: str) -> None:
    token = find_refresh_token(jti)
    if token and token.revoked_at is None:
        token.revoked_at = datetime.now(UTC)


def revoke_all_refresh_tokens(user_id: int) -> None:
    """Sign the user out everywhere (all browsers and devices)."""
    db.session.execute(
        sa.update(RefreshToken)
        .where(RefreshToken.user_id == user_id, RefreshToken.revoked_at.is_(None))
        .values(revoked_at=datetime.now(UTC))
    )


# ---------- Email-link tokens ----------

VERIFY_SALT = "verify-email"
RESET_SALT = "password-reset"
UNSUBSCRIBE_SALT = "unsubscribe"


def _serializer(salt: str) -> URLSafeTimedSerializer:
    return URLSafeTimedSerializer(current_app.config["SECRET_KEY"], salt=salt)


def make_verify_token(user: User) -> str:
    return _serializer(VERIFY_SALT).dumps({"uid": user.id, "email": user.email})


def make_reset_token(user: User) -> str:
    # Part of the current password hash is inside the token. After the password
    # changes, the token no longer matches, so each link works only once.
    return _serializer(RESET_SALT).dumps({"uid": user.id, "ph": user.password_hash[-16:]})


class LinkTokenError(Exception):
    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code
        self.message = message


def _load(salt: str, token: str, max_age_key: str) -> dict:
    max_age = int(current_app.config[max_age_key].total_seconds())
    try:
        return _serializer(salt).loads(token, max_age=max_age)
    except SignatureExpired:
        raise LinkTokenError("link_expired", "This link has expired. Ask for a new one.") from None
    except BadSignature:
        raise LinkTokenError("link_invalid", "This link is not valid.") from None


def read_verify_token(token: str) -> User:
    data = _load(VERIFY_SALT, token, "EMAIL_VERIFY_MAX_AGE")
    user = db.session.get(User, data.get("uid"))
    # The email must still be the same one the link was sent to.
    if user is None or user.email != data.get("email"):
        raise LinkTokenError("link_invalid", "This link is not valid.")
    return user


def read_reset_token(token: str) -> User:
    data = _load(RESET_SALT, token, "PASSWORD_RESET_MAX_AGE")
    user = db.session.get(User, data.get("uid"))
    if user is None or user.password_hash[-16:] != data.get("ph"):
        raise LinkTokenError("link_used", "This link was already used. Ask for a new one.")
    return user


def make_unsubscribe_token(user: User) -> str:
    """For the "stop all emails" link in every reminder. It never expires (like most
    newsletters), but it can only turn emails off, so a leaked link can't do harm."""
    return _serializer(UNSUBSCRIBE_SALT).dumps({"uid": user.id})


def read_unsubscribe_token(token: str) -> User:
    try:
        data = _serializer(UNSUBSCRIBE_SALT).loads(token)
    except BadSignature:
        raise LinkTokenError("link_invalid", "This link is not valid.") from None
    user = db.session.get(User, data.get("uid"))
    if user is None:
        raise LinkTokenError("link_invalid", "This link is not valid.")
    return user
