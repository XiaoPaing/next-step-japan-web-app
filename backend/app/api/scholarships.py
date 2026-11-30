"""Public scholarship pages (design p.10).

GET /api/v1/scholarships                 search with filters
GET /api/v1/scholarships/{id or slug}    one scholarship
"""

from flask_smorest import Blueprint

from app.catalog.scholarships import scholarship_detail, search_scholarships
from app.pagination import page_response
from app.schemas.catalog import (
    ScholarshipDetailSchema,
    ScholarshipPageSchema,
    ScholarshipSearchArgs,
)

blp = Blueprint("scholarships", __name__, url_prefix="/api/v1", description="Scholarships")


@blp.route("/scholarships")
@blp.arguments(ScholarshipSearchArgs, location="query")
@blp.response(200, ScholarshipPageSchema)
def list_scholarships(args):
    """Search scholarships"""
    items, total = search_scholarships(args)
    return page_response(items, total, args["page"], args["per_page"])


@blp.route("/scholarships/<string:key>")
@blp.response(200, ScholarshipDetailSchema)
def get_scholarship(key):
    """One scholarship, by id or slug"""
    return scholarship_detail(key)
