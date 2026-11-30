"""Sign up, sign in, sign out, refresh, email verification, password reset (HLD F1).

POST /api/v1/auth/register                 create an account (and sign in)
POST /api/v1/auth/login                    sign in
POST /api/v1/auth/refresh                  new access token (uses the refresh cookie)
POST /api/v1/auth/logout                   sign out
POST /api/v1/auth/verify-email             confirm the email address (link in email)
POST /api/v1/auth/resend-verification      send the confirmation email again
POST /api/v1/auth/password-reset           email a reset link
POST /api/v1/auth/password-reset/confirm   set a new password (link in email)
"""

from datetime import UTC, datetime
from functools import cache

import sqlalchemy as sa
from flask import after_this_request, current_app
from flask_jwt_extended import (
    get_jwt,
    jwt_required,
    set_refresh_cookies,
    unset_jwt_cookies,
    verify_jwt_in_request,
)
from flask_smorest import Blueprint

from app.auth import AUTH_DOC, current_user, login_required
from app.auth.tokens import (
    LinkTokenError,
    issue_tokens,
    make_reset_token,
    make_verify_token,
    read_reset_token,
    read_verify_token,
    revoke_all_refresh_tokens,
    revoke_refresh_token,
)
from app.emails import send_password_reset_email, send_verification_email
from app.errors import APIError
from app.extensions import db, limiter
from app.models import NotificationSettings, User
from app.schemas.users import (
    AuthResponseSchema,
    LoginSchema,
    MessageSchema,
    PasswordResetConfirmSchema,
    PasswordResetRequestSchema,
    RegisterSchema,
    TokenSchema,
)
from app.security import hash_password, verify_password

blp = Blueprint(
    "auth", __name__, url_prefix="/api/v1/auth", description="Sign up, sign in and passwords"
)


@cache
def _dummy_hash() -> str:
    return hash_password("not-a-real-password")


def find_user_by_email(email: str) -> User | None:
    return db.session.scalar(sa.select(User).where(User.email == email))


def signed_in_response(user: User) -> dict:
    """Make tokens, put the refresh token in a cookie, return the access token."""
    access, refresh = issue_tokens(user)

    @after_this_request
    def _set_cookie(response):
        # The library would keep the cookie for 1 year; match the token instead (7 days).
        lifetime = current_app.config["JWT_REFRESH_TOKEN_EXPIRES"]
        set_refresh_cookies(response, refresh, max_age=int(lifetime.total_seconds()))
        return response

    return {"access_token": access, "user": user}


@blp.route("/register", methods=["POST"])
@blp.arguments(RegisterSchema)
@blp.response(201, AuthResponseSchema)
@limiter.limit("10 per hour")
def register(data):
    """Create a student account. The user is signed in right away."""
    if find_user_by_email(data["email"]):
        raise APIError(409, "email_taken", "An account with this email already exists.")

    user = User(
        email=data["email"],
        password_hash=hash_password(data["password"]),
        display_name=data["display_name"].strip(),
        preferred_lang=data["preferred_lang"],
        notification_settings=NotificationSettings(),
    )
    db.session.add(user)
    db.session.flush()  # gives user.id
    result = signed_in_response(user)
    db.session.commit()

    send_verification_email(user, make_verify_token(user))
    return result


@blp.route("/login", methods=["POST"])
@blp.arguments(LoginSchema)
@blp.response(200, AuthResponseSchema)
@limiter.limit("5 per minute")  # HLD §10: login 5 / min / IP
def login(data):
    """Sign in with email and password."""
    user = find_user_by_email(data["email"])
    # Always check a password, even for an unknown email, so the answer takes the
    # same time either way and nobody can find out which emails have accounts.
    password_ok = verify_password(user.password_hash if user else _dummy_hash(), data["password"])
    if not user or not password_ok:
        raise APIError(401, "invalid_credentials", "Email or password is wrong.")
    if not user.is_active:
        raise APIError(403, "account_disabled", "This account has been disabled.")

    user.last_login_at = datetime.now(UTC)
    result = signed_in_response(user)
    db.session.commit()
    return result


@blp.route("/refresh", methods=["POST"])
@blp.response(200, AuthResponseSchema)
@jwt_required(refresh=True, locations=["cookies"])
def refresh():
    """Get a new access token. Needs the refresh cookie and the X-CSRF-TOKEN header."""
    user = current_user()
    revoke_refresh_token(get_jwt()["jti"])  # rotation: the old refresh token is used up
    result = signed_in_response(user)
    db.session.commit()
    return result


@blp.route("/logout", methods=["POST"])
@blp.response(204)
def logout():
    """Sign out: cancel the refresh token and delete the cookies. Always succeeds."""
    try:
        verify_jwt_in_request(refresh=True, locations=["cookies"])
        revoke_refresh_token(get_jwt()["jti"])
        db.session.commit()
    except Exception:
        db.session.rollback()  # no valid cookie: nothing to cancel

    @after_this_request
    def _clear(response):
        unset_jwt_cookies(response)
        return response


@blp.route("/verify-email", methods=["POST"])
@blp.arguments(TokenSchema)
@blp.response(200, MessageSchema)
def verify_email(data):
    """Confirm the email address with the token from the email link."""
    try:
        user = read_verify_token(data["token"])
    except LinkTokenError as err:
        raise APIError(400, err.code, err.message) from None
    user.email_verified = True
    db.session.commit()
    return {"message": "Your email address is confirmed."}


@blp.route("/resend-verification", methods=["POST"])
@blp.doc(**AUTH_DOC)
@blp.response(202, MessageSchema)
@login_required
@limiter.limit("3 per hour")
def resend_verification():
    """Send the confirmation email again."""
    user = current_user()
    if user.email_verified:
        return {"message": "Your email address is already confirmed."}
    send_verification_email(user, make_verify_token(user))
    return {"message": "We sent a new confirmation email."}


@blp.route("/password-reset", methods=["POST"])
@blp.arguments(PasswordResetRequestSchema)
@blp.response(202, MessageSchema)
@limiter.limit("5 per hour")
def request_password_reset(data):
    """Email a password reset link. Same answer whether or not the email has an account."""
    user = find_user_by_email(data["email"])
    if user and user.is_active:
        send_password_reset_email(user, make_reset_token(user))
    return {"message": "If an account exists for this email, we sent a reset link."}


@blp.route("/password-reset/confirm", methods=["POST"])
@blp.arguments(PasswordResetConfirmSchema)
@blp.response(200, MessageSchema)
@limiter.limit("10 per hour")
def confirm_password_reset(data):
    """Set a new password with the token from the email link. Signs out all devices."""
    try:
        user = read_reset_token(data["token"])
    except LinkTokenError as err:
        raise APIError(400, err.code, err.message) from None

    user.password_hash = hash_password(data["password"])
    user.email_verified = True  # they opened a link sent to this address
    revoke_all_refresh_tokens(user.id)
    db.session.commit()
    return {"message": "Your password has been changed. Please sign in."}
