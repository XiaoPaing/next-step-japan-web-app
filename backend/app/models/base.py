"""Columns shared by many tables ("mixins").

A mixin is a small class whose columns get added to every model that lists it:

    class School(PublicDataMixin, TimestampMixin, db.Model): ...
"""

from datetime import datetime

import sqlalchemy as sa
from sqlalchemy.orm import Mapped, declared_attr, mapped_column

from app.models.enums import PublishStatus, enum_column


def now_column(**kwargs):
    return mapped_column(sa.DateTime(timezone=True), server_default=sa.func.now(), **kwargs)


class TimestampMixin:
    """created_at / updated_at, filled in automatically."""

    created_at: Mapped[datetime] = now_column(nullable=False)
    updated_at: Mapped[datetime] = now_column(nullable=False, onupdate=sa.func.now())


class PublicDataMixin:
    """HLD §6: every public data table has status, source_url, last_verified_at
    and updated_by, so students only see checked data and can see how fresh it is.
    """

    status: Mapped[PublishStatus] = mapped_column(
        enum_column(PublishStatus),
        nullable=False,
        default=PublishStatus.DRAFT,
        server_default=PublishStatus.DRAFT.value,
        index=True,
    )
    source_url: Mapped[str | None] = mapped_column(sa.String(500))
    last_verified_at: Mapped[datetime | None] = mapped_column(sa.DateTime(timezone=True))

    @declared_attr
    def updated_by(cls) -> Mapped[int | None]:
        return mapped_column(sa.ForeignKey("users.id", ondelete="SET NULL"))
