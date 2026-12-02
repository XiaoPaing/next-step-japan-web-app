"""My favorites (HLD M4). Signed-in students only.

GET    /api/v1/favorites?type=school   my favorites with a short summary (for My page)
GET    /api/v1/favorites/ids           only what is favorited (for the heart buttons)
POST   /api/v1/favorites               {target_type, target_id}  -> 201 new, 200 already there
DELETE /api/v1/favorites/{id}          remove one
"""

from flask_smorest import Blueprint

from app import favorites
from app.auth import AUTH_DOC, current_user, login_required
from app.models.enums import FavoriteTarget
from app.schemas.favorites import (
    AddFavoriteSchema,
    FavoriteKeySchema,
    FavoriteListArgs,
    FavoriteSchema,
)

blp = Blueprint("favorites", __name__, url_prefix="/api/v1/favorites", description="My favorites")


@blp.route("", methods=["GET"])
@blp.doc(**AUTH_DOC)
@blp.arguments(FavoriteListArgs, location="query")
@blp.response(200, FavoriteSchema(many=True))
@login_required
def list_favorites(args):
    """My favorites, newest first, each with a short summary"""
    target = FavoriteTarget(args["type"]) if args.get("type") else None
    return favorites.with_details(favorites.my_favorites(current_user(), target))


@blp.route("/ids", methods=["GET"])
@blp.doc(**AUTH_DOC)
@blp.response(200, FavoriteKeySchema(many=True))
@login_required
def favorite_ids():
    """What I have favorited (small list for the heart buttons)"""
    return favorites.my_favorites(current_user())


@blp.route("", methods=["POST"])
@blp.doc(**AUTH_DOC)
@blp.arguments(AddFavoriteSchema)
@blp.response(201, FavoriteKeySchema)
@blp.alt_response(200, schema=FavoriteKeySchema, description="It was already a favorite")
@login_required
def add_favorite(data):
    """Favorite a published school, major, scholarship or event"""
    favorite, created = favorites.add(
        current_user(), FavoriteTarget(data["target_type"]), data["target_id"]
    )
    return favorite, 201 if created else 200


@blp.route("/<int:favorite_id>", methods=["DELETE"])
@blp.doc(**AUTH_DOC)
@blp.response(204)
@login_required
def remove_favorite(favorite_id: int):
    """Remove one of my favorites"""
    favorites.remove(current_user(), favorite_id)
