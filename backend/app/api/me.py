"""The signed-in user's own profile.

GET    /api/v1/me    who am I?
PATCH  /api/v1/me    change display name, language or JLPT level
DELETE /api/v1/me    delete my account (password needed)
"""

import sqlalchemy as sa
from flask import after_this_request
from flask_jwt_extended import unset_jwt_cookies
from flask_smorest import Blueprint
from marshmallow import Schema, fields

from app.auth import AUTH_DOC, current_user, login_required
from app.errors import APIError
from app.extensions import db
from app.models import User
from app.models.enums import Role
from app.schemas.users import UpdateMeSchema, UserSchema
from app.security import verify_password

blp = Blueprint("me", __name__, url_prefix="/api/v1/me", description="My profile")


@blp.route("", methods=["GET"])
@blp.doc(**AUTH_DOC)
@blp.response(200, UserSchema)
@login_required
def get_me():
    """Get my profile"""
    return current_user()


@blp.route("", methods=["PATCH"])
@blp.doc(**AUTH_DOC)
@blp.arguments(UpdateMeSchema)
@blp.response(200, UserSchema)
@login_required
def update_me(data):
    """Change my display name, preferred language or JLPT level"""
    user = current_user()
    if "display_name" in data:
        user.display_name = data["display_name"].strip()
    if "preferred_lang" in data:
        user.preferred_lang = data["preferred_lang"]
    if "jlpt_level" in data:
        user.jlpt_level = data["jlpt_level"]
    db.session.commit()
    return user


class DeleteMeSchema(Schema):
    password = fields.String(required=True, metadata={"description": "To confirm it's really you"})


@blp.route("", methods=["DELETE"])
@blp.doc(**AUTH_DOC)
@blp.arguments(DeleteMeSchema)
@blp.response(204)
@login_required
def delete_me(data):
    """Delete my account (HLD §10): favorites, saved words and settings are deleted,
    comments stay but no longer show who wrote them."""
    user = current_user()
    if not verify_password(user.password_hash, data["password"]):
        raise APIError(
            400,
            "wrong_password",
            "The password is not correct.",
            {"password": ["The password is not correct."]},
        )
    if user.role == Role.ADMIN:
        admins = db.session.scalar(
            sa.select(sa.func.count()).where(User.role == Role.ADMIN, User.is_active)
        )
        if admins <= 1:
            raise APIError(
                409, "last_admin", "You are the only admin. Make someone else an admin first."
            )
    # Delete with SQL so the database rules do the rest (CASCADE / SET NULL, see models).
    db.session.execute(sa.delete(User).where(User.id == user.id))
    db.session.commit()

    @after_this_request
    def _clear(response):
        unset_jwt_cookies(response)  # sign out in this browser too
        return response
