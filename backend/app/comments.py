"""Comments and reports (HLD M7, flow F6, step 3.4).

    1. A signed-in user with a confirmed email posts a comment on a school or a
       major page. It shows right away (no checking first, HLD §19).
    2. Any signed-in user can report someone else's comment, with a reason.
    3. Admins see reported comments in Admin -> Reports and hide or delete the
       comment, or dismiss the reports. One decision closes all its open reports.

Comment text is stored as typed and shown as plain text (React escapes it), so
HTML or scripts in a comment can never run.
"""

import sqlalchemy as sa
from sqlalchemy.orm import selectinload

from app.catalog import published
from app.errors import APIError
from app.extensions import db
from app.models import Comment, Major, Report, School, User
from app.models.enums import CommentStatus, CommentTarget, ReportAction, ReportStatus
from app.timeutil import now_utc


def check_target(target: CommentTarget, target_id: int) -> None:
    """Comments only on published schools and majors (of published schools)."""
    if target == CommentTarget.SCHOOL:
        query = sa.select(School.id).where(School.id == target_id, published(School))
    else:
        query = (
            sa.select(Major.id)
            .join(School, School.id == Major.school_id)
            .where(Major.id == target_id, published(Major), published(School))
        )
    if db.session.scalar(query) is None:
        raise APIError(404, "not_found", "Page not found.")


def visible_comments(target: CommentTarget, target_id: int, page: int, per_page: int):
    """Newest first. Returns (comments, total)."""
    where = (
        Comment.target_type == target,
        Comment.target_id == target_id,
        Comment.status == CommentStatus.VISIBLE,
    )
    total = db.session.scalar(sa.select(sa.func.count()).select_from(Comment).where(*where))
    comments = db.session.scalars(
        sa.select(Comment)
        .where(*where)
        .options(selectinload(Comment.user))  # authors in one extra query, not one each
        .order_by(Comment.created_at.desc(), Comment.id.desc())
        .offset((page - 1) * per_page)
        .limit(per_page)
    ).all()
    return comments, total


def reported_by(user: User | None, comment_ids: list[int]) -> set[int]:
    """Which of these comments this user already reported (to show "Reported")."""
    if user is None or not comment_ids:
        return set()
    return set(
        db.session.scalars(
            sa.select(Report.comment_id).where(
                Report.reporter_id == user.id, Report.comment_id.in_(comment_ids)
            )
        )
    )


def post(user: User, target: CommentTarget, target_id: int, body: str) -> Comment:
    if not user.email_verified:
        # Confirming the email is what lets someone write in public (less spam).
        raise APIError(403, "email_not_verified", "Confirm your email address before you comment.")
    check_target(target, target_id)
    comment = Comment(user_id=user.id, target_type=target, target_id=target_id, body=body)
    db.session.add(comment)
    db.session.commit()
    return comment


def _visible(comment_id: int) -> Comment:
    comment = db.session.get(Comment, comment_id)
    if comment is None or comment.status != CommentStatus.VISIBLE:
        raise APIError(404, "not_found", "Comment not found.")
    return comment


def delete_own(user: User, comment_id: int) -> None:
    comment = _visible(comment_id)
    if comment.user_id != user.id:
        raise APIError(403, "forbidden", "You can only delete your own comments.")
    comment.status = CommentStatus.DELETED
    _close_reports(comment, ReportAction.DELETED, handled_by=None)
    db.session.commit()


def report(user: User, comment_id: int, reason: str) -> Report:
    comment = _visible(comment_id)
    if comment.user_id == user.id:
        raise APIError(422, "own_comment", "You can't report your own comment.")
    exists = db.session.scalar(
        sa.select(Report.id).where(Report.reporter_id == user.id, Report.comment_id == comment.id)
    )
    if exists:
        raise APIError(409, "already_reported", "You already reported this comment.")
    new = Report(reporter_id=user.id, comment_id=comment.id, reason=reason)
    db.session.add(new)
    db.session.commit()
    return new


# ---------- Admin ----------

MODERATION = {
    "hide": (CommentStatus.HIDDEN, ReportAction.HIDDEN),
    "delete": (CommentStatus.DELETED, ReportAction.DELETED),
    "dismiss": (None, ReportAction.DISMISSED),  # the comment stays
    "restore": (CommentStatus.VISIBLE, None),  # undo a hide
}


def _close_reports(comment: Comment, action: ReportAction, handled_by: int | None) -> int:
    reports = db.session.scalars(
        sa.select(Report).where(Report.comment_id == comment.id, Report.status == ReportStatus.OPEN)
    ).all()
    for item in reports:
        item.status = ReportStatus.RESOLVED
        item.action = action
        item.handled_by = handled_by
        item.handled_at = now_utc()
    return len(reports)


def moderate(admin: User, comment: Comment, action: str) -> int:
    """Apply an admin decision. Returns how many open reports it closed."""
    status, report_action = MODERATION[action]
    if action == "restore" and comment.status != CommentStatus.HIDDEN:
        raise APIError(409, "not_hidden", "Only hidden comments can be shown again.")
    if comment.status == CommentStatus.DELETED:
        raise APIError(409, "comment_deleted", "This comment was deleted.")
    if status is not None:
        comment.status = status
    return _close_reports(comment, report_action, admin.id) if report_action else 0


def open_report_count() -> int:
    return db.session.scalar(
        sa.select(sa.func.count(sa.distinct(Report.comment_id))).where(
            Report.status == ReportStatus.OPEN
        )
    )
