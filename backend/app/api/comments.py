"""Comments on school and major pages, and reporting them (HLD M7, step 3.4).

    GET    /api/v1/schools/{id}/comments     newest first (anyone)
    POST   /api/v1/schools/{id}/comments     write one (signed in, email confirmed)
    GET    /api/v1/majors/{id}/comments
    POST   /api/v1/majors/{id}/comments
    DELETE /api/v1/comments/{id}             delete my own comment
    POST   /api/v1/comments/{id}/report      report someone else's comment

Rate limits (HLD §10): 10 comments per hour and 20 reports per day, per user.
"""

from flask_jwt_extended import get_current_user, get_jwt_identity, verify_jwt_in_request
from flask_limiter.util import get_remote_address
from flask_smorest import Blueprint
from marshmallow import Schema, fields, validate

from app import comments
from app.auth import AUTH_DOC, current_user, login_required
from app.extensions import limiter
from app.models.activity import COMMENT_MAX_LENGTH
from app.models.enums import CommentTarget
from app.pagination import PaginationArgs, page_response, paged_schema

blp = Blueprint("comments", __name__, url_prefix="/api/v1", description="Comments and reports")


def per_user() -> str:
    """Rate-limit key: the signed-in user (not the IP: classmates share school Wi-Fi)."""
    verify_jwt_in_request(optional=True, locations=["headers"])
    identity = get_jwt_identity()
    return f"user:{identity}" if identity else get_remote_address()


class CommentIn(Schema):
    body = fields.String(
        required=True,
        validate=[
            validate.Length(min=1, max=COMMENT_MAX_LENGTH),
            validate.Predicate("strip", error="Write something first."),
        ],
    )


class ReportIn(Schema):
    reason = fields.String(
        required=True,
        validate=[
            validate.Length(min=1, max=500),
            validate.Predicate("strip", error="Tell us what is wrong."),
        ],
    )


class CommentOut(Schema):
    id = fields.Integer()
    body = fields.String()
    created_at = fields.DateTime()
    author_name = fields.Function(
        lambda c: c.user.display_name if c.user else None,
        metadata={"description": "Empty when the author deleted their account"},
    )
    is_mine = fields.Boolean(metadata={"description": "The signed-in user wrote it"})
    reported = fields.Boolean(metadata={"description": "The signed-in user reported it"})


CommentPage = paged_schema(CommentOut, "CommentPage")


def _list(target: CommentTarget, target_id: int, args: dict) -> dict:
    comments.check_target(target, target_id)
    verify_jwt_in_request(optional=True, locations=["headers"])
    user = get_current_user()
    items, total = comments.visible_comments(target, target_id, args["page"], args["per_page"])
    reported = comments.reported_by(user, [c.id for c in items])
    for comment in items:
        comment.is_mine = user is not None and comment.user_id == user.id
        comment.reported = comment.id in reported
    return page_response(items, total, args["page"], args["per_page"])


def _post(target: CommentTarget, target_id: int, data: dict):
    comment = comments.post(current_user(), target, target_id, data["body"].strip())
    comment.is_mine, comment.reported = True, False
    return comment


@blp.route("/schools/<int:school_id>/comments")
@blp.arguments(PaginationArgs, location="query")
@blp.response(200, CommentPage)
def school_comments(args, school_id):
    """Comments on a school, newest first"""
    return _list(CommentTarget.SCHOOL, school_id, args)


@blp.route("/schools/<int:school_id>/comments", methods=["POST"])
@blp.doc(**AUTH_DOC)
@blp.arguments(CommentIn)
@blp.response(201, CommentOut)
@limiter.limit("10 per hour", key_func=per_user)
@login_required
def post_school_comment(data, school_id):
    """Write a comment on a school (email must be confirmed)"""
    return _post(CommentTarget.SCHOOL, school_id, data)


@blp.route("/majors/<int:major_id>/comments")
@blp.arguments(PaginationArgs, location="query")
@blp.response(200, CommentPage)
def major_comments(args, major_id):
    """Comments on a major, newest first"""
    return _list(CommentTarget.MAJOR, major_id, args)


@blp.route("/majors/<int:major_id>/comments", methods=["POST"])
@blp.doc(**AUTH_DOC)
@blp.arguments(CommentIn)
@blp.response(201, CommentOut)
@limiter.limit("10 per hour", key_func=per_user)
@login_required
def post_major_comment(data, major_id):
    """Write a comment on a major (email must be confirmed)"""
    return _post(CommentTarget.MAJOR, major_id, data)


@blp.route("/comments/<int:comment_id>", methods=["DELETE"])
@blp.doc(**AUTH_DOC)
@blp.response(204)
@login_required
def delete_comment(comment_id):
    """Delete my own comment"""
    comments.delete_own(current_user(), comment_id)


@blp.route("/comments/<int:comment_id>/report", methods=["POST"])
@blp.doc(**AUTH_DOC)
@blp.arguments(ReportIn)
@blp.response(201)
@limiter.limit("20 per day", key_func=per_user)
@login_required
def report_comment(data, comment_id):
    """Report someone else's comment to the admins"""
    comments.report(current_user(), comment_id, data["reason"].strip())
