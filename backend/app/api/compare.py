"""Compare (HLD M3). Signed-in students only.

GET /api/v1/compare?type=major&ids=1,2,3   the comparison table (max 3)
GET /api/v1/compare/lists                  my selection: {school: [..], major: [..]}
PUT /api/v1/compare/lists/major            {target_ids: [1, 2]} replaces my selection
"""

from flask_smorest import Blueprint

from app import compare
from app.auth import AUTH_DOC, current_user, login_required
from app.errors import APIError
from app.models.enums import CompareTarget
from app.schemas.compare import (
    CompareArgs,
    CompareListsSchema,
    CompareResultSchema,
    SaveCompareListSchema,
)

blp = Blueprint("compare", __name__, url_prefix="/api/v1/compare", description="Compare")


@blp.route("", methods=["GET"])
@blp.doc(**AUTH_DOC)
@blp.arguments(CompareArgs, location="query")
@blp.response(200, CompareResultSchema)
@login_required
def compare_items(args):
    """Up to 3 schools or majors, with the same rows for each"""
    return compare.compare(CompareTarget(args["type"]), args["ids"])


@blp.route("/lists", methods=["GET"])
@blp.doc(**AUTH_DOC)
@blp.response(200, CompareListsSchema)
@login_required
def my_lists():
    """My compare selection (the "Compare 2 / 3" tray)"""
    return compare.my_lists(current_user())


@blp.route("/lists/<target_type>", methods=["PUT"])
@blp.doc(**AUTH_DOC)
@blp.arguments(SaveCompareListSchema)
@blp.response(200, CompareListsSchema)
@login_required
def save_list(data, target_type: str):
    """Replace my selection of schools or majors (max 3)"""
    if target_type not in {t.value for t in CompareTarget}:
        raise APIError(404, "not_found", "Use /lists/school or /lists/major.")
    user = current_user()
    compare.save_list(user, CompareTarget(target_type), data["target_ids"])
    return compare.my_lists(user)
