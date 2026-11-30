"""The signed-in user's own profile.

GET   /api/v1/me    who am I?
PATCH /api/v1/me    change display name, language or JLPT level
"""

from flask_smorest import Blueprint

from app.auth import AUTH_DOC, current_user, login_required
from app.extensions import db
from app.schemas.users import UpdateMeSchema, UserSchema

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
