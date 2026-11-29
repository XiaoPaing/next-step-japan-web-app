"""Users and accounts (HLD §6)."""

from datetime import datetime

import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import ARRAY
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.extensions import db
from app.models.base import TimestampMixin, now_column
from app.models.enums import Lang, Role, enum_column


class User(TimestampMixin, db.Model):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    # Always saved in lower case by the app, so "A@x.com" and "a@x.com" are one user.
    email: Mapped[str] = mapped_column(sa.String(254), unique=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(sa.String(255), nullable=False)
    display_name: Mapped[str] = mapped_column(sa.String(50), nullable=False)
    role: Mapped[Role] = mapped_column(
        enum_column(Role), nullable=False, default=Role.STUDENT, server_default="student"
    )
    preferred_lang: Mapped[Lang] = mapped_column(
        enum_column(Lang), nullable=False, default=Lang.EN, server_default="en"
    )
    # Student's own JLPT level, 1-5 (N1 = 1). Used as the default search filter.
    jlpt_level: Mapped[int | None] = mapped_column(sa.SmallInteger)
    email_verified: Mapped[bool] = mapped_column(
        nullable=False, default=False, server_default=sa.false()
    )
    is_active: Mapped[bool] = mapped_column(nullable=False, default=True, server_default=sa.true())
    # Secret part of the personal calendar feed URL: /calendar/{token}.ics
    calendar_token: Mapped[str | None] = mapped_column(sa.String(64), unique=True)
    last_login_at: Mapped[datetime | None] = mapped_column(sa.DateTime(timezone=True))

    notification_settings: Mapped["NotificationSettings"] = relationship(
        back_populates="user", cascade="all, delete-orphan", uselist=False
    )

    __table_args__ = (sa.CheckConstraint("jlpt_level BETWEEN 1 AND 5", name="jlpt_level_range"),)

    def __repr__(self) -> str:
        return f"<User {self.id} {self.email} {self.role}>"


class NotificationSettings(db.Model):
    """One row per user. Days before an event to send a reminder (default 7 and 1)."""

    __tablename__ = "notification_settings"

    user_id: Mapped[int] = mapped_column(
        sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    email_enabled: Mapped[bool] = mapped_column(
        nullable=False, default=True, server_default=sa.true()
    )
    remind_open_campus_days: Mapped[list[int]] = mapped_column(
        ARRAY(sa.SmallInteger), nullable=False, default=lambda: [7, 1], server_default="{7,1}"
    )
    remind_deadline_days: Mapped[list[int]] = mapped_column(
        ARRAY(sa.SmallInteger), nullable=False, default=lambda: [7, 1], server_default="{7,1}"
    )
    notify_data_change: Mapped[bool] = mapped_column(
        nullable=False, default=True, server_default=sa.true()
    )

    user: Mapped[User] = relationship(back_populates="notification_settings")


class RefreshToken(db.Model):
    """Issued refresh tokens, so sign-out can revoke them (HLD F1 step 4)."""

    __tablename__ = "refresh_tokens"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(
        sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    jti: Mapped[str] = mapped_column(sa.String(64), unique=True, nullable=False)
    expires_at: Mapped[datetime] = mapped_column(sa.DateTime(timezone=True), nullable=False)
    revoked_at: Mapped[datetime | None] = mapped_column(sa.DateTime(timezone=True))
    created_at: Mapped[datetime] = now_column(nullable=False)
