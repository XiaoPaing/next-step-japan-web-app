"""Paging for list endpoints (HLD §9).

Request:  GET /api/v1/schools?page=2&per_page=20
Response: {"items": [...], "total": 57, "page": 2, "per_page": 20}

Use PaginationArgs in an endpoint with @blp.arguments(PaginationArgs, location="query"),
then build the response with page_response(). From step 0.3 a helper will also
run the database query for you.
"""

from flask import current_app
from marshmallow import Schema, fields, post_load, validate


class PaginationArgs(Schema):
    page = fields.Integer(load_default=1, validate=validate.Range(min=1))
    per_page = fields.Integer(load_default=None, validate=validate.Range(min=1))

    @post_load
    def apply_limits(self, data, **kwargs):
        default = current_app.config["DEFAULT_PER_PAGE"]
        maximum = current_app.config["MAX_PER_PAGE"]
        data["per_page"] = min(data.get("per_page") or default, maximum)
        return data


def page_response(items: list, total: int, page: int, per_page: int) -> dict:
    return {"items": items, "total": total, "page": page, "per_page": per_page}


def paged_schema(item_schema: type[Schema], name: str) -> type[Schema]:
    """Build the response schema for a list, so Swagger shows the item fields.

    Example:  SchoolPage = paged_schema(SchoolSchema, "SchoolPage")
    """
    return Schema.from_dict(
        {
            "items": fields.List(fields.Nested(item_schema)),
            "total": fields.Integer(),
            "page": fields.Integer(),
            "per_page": fields.Integer(),
        },
        name=name,
    )
