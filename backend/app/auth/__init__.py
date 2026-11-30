"""Who is signed in, and who may do what (roles: guest / student / admin, HLD §2).

Use the guards on routes:

    @blp.route("/favorites")
    @login_required                 # any signed-in, active user
    def list_favorites(): ...

    @blp.route("/admin/schools")
    @admin_required                 # admins only (checked on the server, HLD §10)
    def admin_schools(): ...

Inside a guarded route, current_user() is the signed-in User.
"""

from datetime import UTC, datetime, timedelta
from functools import wraps

from flask import Flask
from flask_jwt_extended import current_user as _jwt_current_user
from flask_jwt_extended import verify_jwt_in_request

from app.auth.tokens import find_refresh_token, revoke_all_refresh_tokens
from app.errors import APIError, error_response
from app.extensions import db, jwt
from app.models import User
from app.models.enums import Role

# Two browser tabs may refresh at the same moment with the same token. A token
# replaced less than this long ago is just refused, not treated as stolen.
REUSE_GRACE = timedelta(seconds=30)

# Swagger: shows a lock icon on routes that need sign-in.
AUTH_DOC = {"security": [{"bearerAuth": []}]}


def current_user() -> User:
    return _jwt_current_user


def login_required(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        verify_jwt_in_request(locations=["headers"])
        return fn(*args, **kwargs)

    return wrapper


def admin_required(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        verify_jwt_in_request(locations=["headers"])
        # Check the role saved in the database, not only the one inside the token,
        # so an admin who is demoted loses access right away.
        if current_user().role != Role.ADMIN:
            raise APIError(403, "forbidden", "Only admins can do this.")
        return fn(*args, **kwargs)

    return wrapper


def setup_jwt(app: Flask) -> None:
    """Connect Flask-JWT-Extended to our users and our error shape."""
    jwt.init_app(app)

    @jwt.user_lookup_loader
    def load_user(_header, payload) -> User | None:
        user = db.session.get(User, int(payload["sub"]))
        # A disabled account can't use its old tokens either.
        return user if user and user.is_active else None

    @jwt.user_lookup_error_loader
    def user_not_found(_header, _payload):
        return error_response(401, "account_unavailable", "This account is not available.")

    @jwt.token_in_blocklist_loader
    def is_revoked(_header, payload) -> bool:
        if payload["type"] != "refresh":
            return False  # access tokens are short-lived and not stored
        token = find_refresh_token(payload["jti"])
        if token is None:
            return True
        if token.revoked_at is None:
            return False
        # A cancelled token is being used again. Shortly after rotation that is
        # normal (two tabs). Later, it may be a stolen token: sign out everywhere.
        if datetime.now(UTC) - token.revoked_at > REUSE_GRACE:
            revoke_all_refresh_tokens(token.user_id)
            db.session.commit()
        return True

    @jwt.unauthorized_loader
    def missing_token(reason: str):
        if "CSRF" in reason:
            message = "Security check failed. Please sign in again."
            return error_response(401, "csrf_failed", message)
        return error_response(401, "unauthorized", "Please sign in.")

    @jwt.invalid_token_loader
    def invalid_token(_reason: str):
        return error_response(401, "token_invalid", "Your session is not valid. Please sign in.")

    @jwt.expired_token_loader
    def expired_token(_header, _payload):
        # The frontend sees this code and quietly gets a new access token.
        return error_response(401, "token_expired", "Your session has expired.")

    @jwt.revoked_token_loader
    def revoked_token(_header, _payload):
        return error_response(401, "token_revoked", "You were signed out. Please sign in again.")
