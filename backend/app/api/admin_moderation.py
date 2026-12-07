"""Admin: reported comments and user accounts (HLD M7 + "manage users", step 3.4).

    GET   /api/v1/admin/reports?status=open    reported comments, with every reason
    PATCH /api/v1/admin/comments/{id}          {"action": hide | delete | dismiss | restore}
    GET   /api/v1/admin/users?q=               find accounts
    PATCH /api/v1/admin/users/{id}             {"is_active": false} / {"role": "admin"}

Every decision is written to the audit log.
"""

import sqlalchemy as sa
from flask_smorest import Blueprint
from marshmallow import Schema, fields, validate

from app import comments
from app.admin.changes import audit
from app.auth import AUTH_DOC, admin_required, current_user
from app.catalog import like_pattern
from app.errors import APIError
from app.extensions import db
from app.models import Comment, Major, Report, School, User
from app.models.enums import CommentTarget, ReportStatus, Role

blp = Blueprint(
    "admin_moderation", __name__, url_prefix="/api/v1/admin", description="Admin: reports, users"
)


# ---------- Reports ----------


class ReportArgs(Schema):
    status = fields.String(load_default="open", validate=validate.OneOf(["open", "resolved"]))


class ReportOut(Schema):
    id = fields.Integer()
    reason = fields.String()
    created_at = fields.DateTime()
    reporter_name = fields.String(allow_none=True)
    status = fields.String()
    action = fields.String(allow_none=True)


class ReportedComment(Schema):
    id = fields.Integer()
    body = fields.String()
    status = fields.String(metadata={"description": "visible / hidden / deleted"})
    created_at = fields.DateTime()
    author_id = fields.Integer(allow_none=True)
    author_name = fields.String(allow_none=True)
    target_type = fields.String()
    target_id = fields.Integer()
    target_name = fields.String(metadata={"description": "School (and major) name, Japanese"})
    target_path = fields.String(metadata={"description": "Page on the site, e.g. /schools/12"})
    reports = fields.List(fields.Nested(ReportOut))


class ModerateIn(Schema):
    action = fields.String(
        required=True, validate=validate.OneOf(["hide", "delete", "dismiss", "restore"])
    )


class ModerateOut(Schema):
    id = fields.Integer()
    status = fields.String()
    closed_reports = fields.Integer()


def _targets(rows: list[Comment]) -> dict[tuple[str, int], tuple[str, str]]:
    """(type, id) -> (name, page path), with one query per kind."""
    found: dict[tuple[str, int], tuple[str, str]] = {}
    school_ids = {c.target_id for c in rows if c.target_type == CommentTarget.SCHOOL}
    major_ids = {c.target_id for c in rows if c.target_type == CommentTarget.MAJOR}
    if school_ids:
        for school in db.session.scalars(sa.select(School).where(School.id.in_(school_ids))):
            found[("school", school.id)] = (school.name_ja, f"/schools/{school.id}")
    if major_ids:
        query = (
            sa.select(Major, School)
            .join(School, School.id == Major.school_id)
            .where(Major.id.in_(major_ids))
        )
        for major, school in db.session.execute(query):
            found[("major", major.id)] = (
                f"{school.name_ja} / {major.name_ja}",
                f"/schools/{school.id}?major={major.id}",
            )
    return found


@blp.route("/reports")
@blp.doc(**AUTH_DOC)
@blp.arguments(ReportArgs, location="query")
@blp.response(200, ReportedComment(many=True))
@admin_required
def list_reports(args):
    """Reported comments: open ones (to decide) or resolved ones (history, latest 100)"""
    status = ReportStatus(args["status"])
    latest = sa.func.max(Report.created_at)
    ids_query = (
        sa.select(Report.comment_id)
        .where(Report.status == status)
        .group_by(Report.comment_id)
        .order_by(latest.desc())
        .limit(100)
    )
    ids = list(db.session.scalars(ids_query))
    if not ids:
        return []
    rows = {c.id: c for c in db.session.scalars(sa.select(Comment).where(Comment.id.in_(ids)))}
    reports = db.session.execute(
        sa.select(Report, User.display_name)
        .outerjoin(User, User.id == Report.reporter_id)
        .where(Report.comment_id.in_(ids), Report.status == status)
        .order_by(Report.created_at)
    ).all()
    by_comment: dict[int, list[dict]] = {}
    for report, reporter_name in reports:
        by_comment.setdefault(report.comment_id, []).append(
            {
                "id": report.id,
                "reason": report.reason,
                "created_at": report.created_at,
                "reporter_name": reporter_name,
                "status": report.status,
                "action": report.action,
            }
        )
    targets = _targets(list(rows.values()))
    result = []
    for comment_id in ids:
        comment = rows[comment_id]
        name, path = targets.get((comment.target_type, comment.target_id), ("?", "/schools"))
        result.append(
            {
                "id": comment.id,
                "body": comment.body,
                "status": comment.status,
                "created_at": comment.created_at,
                "author_id": comment.user_id,
                "author_name": comment.user.display_name if comment.user else None,
                "target_type": comment.target_type,
                "target_id": comment.target_id,
                "target_name": name,
                "target_path": path,
                "reports": by_comment.get(comment_id, []),
            }
        )
    return result


@blp.route("/comments/<int:comment_id>", methods=["PATCH"])
@blp.doc(**AUTH_DOC)
@blp.arguments(ModerateIn)
@blp.response(200, ModerateOut)
@admin_required
def moderate_comment(data, comment_id):
    """Hide or delete a comment, dismiss its reports, or show a hidden one again"""
    comment = db.session.get(Comment, comment_id)
    if comment is None:
        raise APIError(404, "not_found", "Comment not found.")
    admin = current_user()
    closed = comments.moderate(admin, comment, data["action"])
    audit(admin, data["action"], "comments", comment.id, closed_reports=closed)
    db.session.commit()
    return {"id": comment.id, "status": comment.status, "closed_reports": closed}


# ---------- Users ----------


class UserArgs(Schema):
    q = fields.String(validate=validate.Length(max=100))
    role = fields.String(validate=validate.OneOf(["student", "admin"]))
    page = fields.Integer(load_default=1, validate=validate.Range(min=1))
    per_page = fields.Integer(load_default=50, validate=validate.Range(min=1, max=100))


class UserRow(Schema):
    id = fields.Integer()
    email = fields.String()
    display_name = fields.String()
    role = fields.String()
    is_active = fields.Boolean()
    email_verified = fields.Boolean()
    created_at = fields.DateTime()
    last_login_at = fields.DateTime(allow_none=True)


class UserPage(Schema):
    items = fields.List(fields.Nested(UserRow))
    total = fields.Integer()
    page = fields.Integer()
    per_page = fields.Integer()


class UserPatch(Schema):
    is_active = fields.Boolean()
    role = fields.String(validate=validate.OneOf(["student", "admin"]))


@blp.route("/users")
@blp.doc(**AUTH_DOC)
@blp.arguments(UserArgs, location="query")
@blp.response(200, UserPage)
@admin_required
def list_users(args):
    """Find accounts by name or email (newest first)"""
    where = []
    if args.get("q"):
        pattern = like_pattern(args["q"])
        where.append(
            sa.or_(
                User.email.ilike(pattern, escape="\\"),
                User.display_name.ilike(pattern, escape="\\"),
            )
        )
    if args.get("role"):
        where.append(User.role == Role(args["role"]))
    total = db.session.scalar(sa.select(sa.func.count()).select_from(User).where(*where))
    users = db.session.scalars(
        sa.select(User)
        .where(*where)
        .order_by(User.created_at.desc(), User.id.desc())
        .offset((args["page"] - 1) * args["per_page"])
        .limit(args["per_page"])
    ).all()
    return {"items": users, "total": total, "page": args["page"], "per_page": args["per_page"]}


@blp.route("/users/<int:user_id>", methods=["PATCH"])
@blp.doc(**AUTH_DOC)
@blp.arguments(UserPatch)
@blp.response(200, UserRow)
@admin_required
def update_user(data, user_id):
    """Deactivate / reactivate an account, or make someone an admin / a student"""
    admin = current_user()
    user = db.session.get(User, user_id)
    if user is None:
        raise APIError(404, "not_found", "User not found.")
    if user.id == admin.id:
        raise APIError(409, "self_change", "You can't change your own account here.")
    removes_admin = (
        user.role == Role.ADMIN
        and user.is_active
        and (data.get("is_active") is False or data.get("role") == "student")
    )
    if removes_admin:
        admins = db.session.scalar(
            sa.select(sa.func.count()).where(User.role == Role.ADMIN, User.is_active)
        )
        if admins <= 1:
            raise APIError(409, "last_admin", "There must always be at least one admin.")
    changes = {}
    if "is_active" in data and data["is_active"] != user.is_active:
        user.is_active = data["is_active"]  # signed out at once: every request checks it
        changes["is_active"] = data["is_active"]
    if "role" in data and data["role"] != user.role:
        user.role = Role(data["role"])
        changes["role"] = data["role"]
    if changes:
        audit(admin, "update", "users", user.id, **changes)
    db.session.commit()
    return user
