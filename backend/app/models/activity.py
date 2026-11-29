"""User activity: favorites, compare, comments, reports, sent notifications (HLD §6).

Favorites, comments and reports point at different kinds of things (a school, a
major, ...). They store target_type + target_id instead of a foreign key, so one
table works for every kind.
"""

from datetime import date, datetime

import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import ARRAY
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.extensions import db
from app.models.base import TimestampMixin, now_column
from app.models.enums import (
    CommentStatus,
    CommentTarget,
    CompareTarget,
    DataTarget,
    FavoriteTarget,
    NotificationKind,
    ReportAction,
    ReportStatus,
    enum_column,
)

COMMENT_MAX_LENGTH = 1000
COMPARE_MAX_ITEMS = 3


class Favorite(db.Model):
    __tablename__ = "favorites"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(
        sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    target_type: Mapped[FavoriteTarget] = mapped_column(enum_column(FavoriteTarget), nullable=False)
    target_id: Mapped[int] = mapped_column(nullable=False)
    created_at: Mapped[datetime] = now_column(nullable=False)

    __table_args__ = (
        # The same thing can only be favorited once per user.
        sa.UniqueConstraint("user_id", "target_type", "target_id"),
        # Fast "who favorited this school?" for data-change emails.
        sa.Index("ix_favorites_target", "target_type", "target_id"),
    )


class CompareList(db.Model):
    """Saved compare selection, max 3 items. One list per user and type."""

    __tablename__ = "compare_lists"

    user_id: Mapped[int] = mapped_column(
        sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    target_type: Mapped[CompareTarget] = mapped_column(enum_column(CompareTarget), primary_key=True)
    target_ids: Mapped[list[int]] = mapped_column(
        ARRAY(sa.Integer), nullable=False, default=list, server_default="{}"
    )
    updated_at: Mapped[datetime] = now_column(nullable=False, onupdate=sa.func.now())

    __table_args__ = (
        sa.CheckConstraint(
            f"cardinality(target_ids) <= {COMPARE_MAX_ITEMS}", name="max_compare_items"
        ),
    )


class Comment(TimestampMixin, db.Model):
    __tablename__ = "comments"

    id: Mapped[int] = mapped_column(primary_key=True)
    # Empty when the author deleted their account (comment kept, shown as anonymous).
    user_id: Mapped[int | None] = mapped_column(sa.ForeignKey("users.id", ondelete="SET NULL"))
    target_type: Mapped[CommentTarget] = mapped_column(enum_column(CommentTarget), nullable=False)
    target_id: Mapped[int] = mapped_column(nullable=False)
    body: Mapped[str] = mapped_column(sa.Text, nullable=False)
    status: Mapped[CommentStatus] = mapped_column(
        enum_column(CommentStatus),
        nullable=False,
        default=CommentStatus.VISIBLE,
        server_default="visible",
    )

    user = relationship("User")

    __table_args__ = (
        sa.Index("ix_comments_target", "target_type", "target_id", "created_at"),
        sa.CheckConstraint(
            f"char_length(body) BETWEEN 1 AND {COMMENT_MAX_LENGTH}", name="body_length"
        ),
    )


class Report(TimestampMixin, db.Model):
    """A user reports a comment; admins handle it in the report queue."""

    __tablename__ = "reports"

    id: Mapped[int] = mapped_column(primary_key=True)
    reporter_id: Mapped[int | None] = mapped_column(sa.ForeignKey("users.id", ondelete="SET NULL"))
    comment_id: Mapped[int] = mapped_column(
        sa.ForeignKey("comments.id", ondelete="CASCADE"), nullable=False, index=True
    )
    reason: Mapped[str] = mapped_column(sa.String(500), nullable=False)
    status: Mapped[ReportStatus] = mapped_column(
        enum_column(ReportStatus),
        nullable=False,
        default=ReportStatus.OPEN,
        server_default="open",
        index=True,
    )
    action: Mapped[ReportAction | None] = mapped_column(enum_column(ReportAction))
    handled_by: Mapped[int | None] = mapped_column(sa.ForeignKey("users.id", ondelete="SET NULL"))
    handled_at: Mapped[datetime | None] = mapped_column(sa.DateTime(timezone=True))

    __table_args__ = (
        # One report per user per comment.
        sa.UniqueConstraint("reporter_id", "comment_id"),
    )


class DataReport(TimestampMixin, db.Model):
    """Added to the HLD model: "Found wrong data? Tell us" on detail pages."""

    __tablename__ = "data_reports"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int | None] = mapped_column(sa.ForeignKey("users.id", ondelete="SET NULL"))
    target_type: Mapped[DataTarget] = mapped_column(enum_column(DataTarget), nullable=False)
    target_id: Mapped[int] = mapped_column(nullable=False)
    message: Mapped[str] = mapped_column(sa.String(1000), nullable=False)
    status: Mapped[ReportStatus] = mapped_column(
        enum_column(ReportStatus),
        nullable=False,
        default=ReportStatus.OPEN,
        server_default="open",
        index=True,
    )
    action: Mapped[ReportAction | None] = mapped_column(enum_column(ReportAction))
    handled_by: Mapped[int | None] = mapped_column(sa.ForeignKey("users.id", ondelete="SET NULL"))
    handled_at: Mapped[datetime | None] = mapped_column(sa.DateTime(timezone=True))


class NotificationLog(db.Model):
    """Every reminder email sent, so the same one is never sent twice (HLD F3)."""

    __tablename__ = "notifications_log"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(
        sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    kind: Mapped[NotificationKind] = mapped_column(enum_column(NotificationKind), nullable=False)
    target_type: Mapped[str] = mapped_column(sa.String(32), nullable=False)
    target_id: Mapped[int] = mapped_column(nullable=False)
    # Which reminder this was: the event date + days before, e.g. "2026-12-12:7".
    # Data-change emails use the change date.
    remind_key: Mapped[str] = mapped_column(sa.String(40), nullable=False)
    for_date: Mapped[date | None]
    sent_at: Mapped[datetime] = now_column(nullable=False)

    __table_args__ = (
        sa.UniqueConstraint("user_id", "kind", "target_type", "target_id", "remind_key"),
    )
