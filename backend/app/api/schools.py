"""Public school and major pages (HLD M2). Guests can use all of these.

GET /api/v1/schools                 search with filters (design p.6)
GET /api/v1/schools/{id or slug}    school page (design p.7)
GET /api/v1/schools/{id}/majors     the school's majors
GET /api/v1/majors/{id}             major detail with admission routes
"""

from flask_smorest import Blueprint

from app.catalog.schools import major_detail, school_detail, school_majors, search_schools
from app.pagination import page_response
from app.schemas.catalog import (
    MajorDetailSchema,
    MajorSummarySchema,
    SchoolDetailSchema,
    SchoolPageSchema,
    SchoolSearchArgs,
)

blp = Blueprint("schools", __name__, url_prefix="/api/v1", description="Schools and majors")


@blp.route("/schools")
@blp.arguments(SchoolSearchArgs, location="query")
@blp.response(200, SchoolPageSchema)
def list_schools(args):
    """Search schools.

    Filters can be repeated: `?type=university&type=vocational&field=it`.
    A school matches when one of its majors matches all major filters.
    """
    items, total = search_schools(args)
    return page_response(items, total, args["page"], args["per_page"])


@blp.route("/schools/<string:key>")
@blp.response(200, SchoolDetailSchema)
def get_school(key):
    """One school, by id (`12`) or slug (`waseda`)"""
    return school_detail(key)


@blp.route("/schools/<string:key>/majors")
@blp.response(200, MajorSummarySchema(many=True))
def list_school_majors(key):
    """The school's published majors"""
    return school_majors(key)


@blp.route("/majors/<int:major_id>")
@blp.response(200, MajorDetailSchema)
def get_major(major_id):
    """One major, with its admission routes (exam types, dates)"""
    return major_detail(major_id)
