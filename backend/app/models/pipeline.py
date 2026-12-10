"""Data pipeline: imports, change proposals, audit log (HLD §6, flow F7).

How a change reaches students:
  1. An admin creates a NEW record -> saved with status "draft" (students can't see it).
  2. Changes to an existing record (admin edit, CSV row, later the crawler) never
     touch the live row. Each changed field becomes one change_proposal.
  3. An admin approves or rejects each proposal. Approved values are written to
     the live row, last_verified_at is updated, and the action goes to audit_log.
  4. Publishing a draft is itself a proposal: field "status", new value "published".
"""

from datetime import datetime

import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.extensions import db
from app.models.base import now_column
from app.models.enums import JobKind, JobStatus, ProposalSource, ProposalStatus, enum_column


class ImportJob(db.Model):
    __tablename__ = "import_jobs"

    id: Mapped[int] = mapped_column(primary_key=True)
    kind: Mapped[JobKind] = mapped_column(enum_column(JobKind), nullable=False)
    target_table: Mapped[str | None] = mapped_column(sa.String(50))
    filename: Mapped[str | None] = mapped_column(sa.String(255))
    started_by: Mapped[int | None] = mapped_column(sa.ForeignKey("users.id", ondelete="SET NULL"))
    status: Mapped[JobStatus] = mapped_column(
        enum_column(JobStatus),
        nullable=False,
        default=JobStatus.RUNNING,
        server_default="running",
        index=True,
    )
    rows_total: Mapped[int] = mapped_column(nullable=False, default=0, server_default="0")
    rows_ok: Mapped[int] = mapped_column(nullable=False, default=0, server_default="0")
    rows_failed: Mapped[int] = mapped_column(nullable=False, default=0, server_default="0")
    # [{"row": 5, "field": "tuition_yearly", "message": "Must be a number"}]
    error_log: Mapped[list] = mapped_column(
        JSONB, nullable=False, default=list, server_default="[]"
    )
    started_at: Mapped[datetime] = now_column(nullable=False)
    finished_at: Mapped[datetime | None] = mapped_column(sa.DateTime(timezone=True))


class ChangeProposal(db.Model):
    __tablename__ = "change_proposals"

    id: Mapped[int] = mapped_column(primary_key=True)
    # Changes sent to review together (one "Send changes to review" click or one CSV
    # upload) share a change_set_id, so the review page can group them.
    change_set_id: Mapped[str] = mapped_column(sa.String(36), nullable=False, index=True)
    target_table: Mapped[str] = mapped_column(sa.String(50), nullable=False)
    target_id: Mapped[int] = mapped_column(nullable=False)
    field: Mapped[str] = mapped_column(sa.String(64), nullable=False)
    # Stored as JSON so any column type fits (text, number, date, list).
    old_value: Mapped[object | None] = mapped_column(JSONB)
    new_value: Mapped[object | None] = mapped_column(JSONB)
    source: Mapped[ProposalSource] = mapped_column(enum_column(ProposalSource), nullable=False)
    # The page where the reviewer can check the new value (the official page it came from).
    evidence_url: Mapped[str | None] = mapped_column(sa.String(500))
    # For changes found automatically: the sentence on that page the value was read from.
    evidence_quote: Mapped[str | None] = mapped_column(sa.String(500))
    import_job_id: Mapped[int | None] = mapped_column(
        sa.ForeignKey("import_jobs.id", ondelete="SET NULL")
    )
    status: Mapped[ProposalStatus] = mapped_column(
        enum_column(ProposalStatus),
        nullable=False,
        default=ProposalStatus.PENDING,
        server_default="pending",
        index=True,
    )
    created_by: Mapped[int | None] = mapped_column(sa.ForeignKey("users.id", ondelete="SET NULL"))
    reviewed_by: Mapped[int | None] = mapped_column(sa.ForeignKey("users.id", ondelete="SET NULL"))
    reviewed_at: Mapped[datetime | None] = mapped_column(sa.DateTime(timezone=True))
    created_at: Mapped[datetime] = now_column(nullable=False)

    __table_args__ = (sa.Index("ix_change_proposals_target", "target_table", "target_id"),)


class AuditLog(db.Model):
    """Who changed what, and when."""

    __tablename__ = "audit_log"

    id: Mapped[int] = mapped_column(primary_key=True)
    admin_id: Mapped[int | None] = mapped_column(sa.ForeignKey("users.id", ondelete="SET NULL"))
    action: Mapped[str] = mapped_column(sa.String(50), nullable=False)  # e.g. "proposal.approve"
    target_table: Mapped[str | None] = mapped_column(sa.String(50))
    target_id: Mapped[int | None]
    details: Mapped[dict] = mapped_column(JSONB, nullable=False, default=dict, server_default="{}")
    at: Mapped[datetime] = now_column(nullable=False, index=True)


class JobRun(db.Model):
    """One run of a scheduled job (step 3.5), shown on the admin dashboard.

    job: "daily_reminders" / "hot_topics" / "publish_hot_topics". ok=False means
    something went wrong; message says what (never secrets).
    """

    __tablename__ = "job_runs"

    id: Mapped[int] = mapped_column(primary_key=True)
    job: Mapped[str] = mapped_column(sa.String(40), nullable=False)
    ok: Mapped[bool] = mapped_column(nullable=False)
    message: Mapped[str] = mapped_column(sa.String(1000), nullable=False, default="")
    ran_at: Mapped[datetime] = now_column(nullable=False)

    __table_args__ = (sa.Index("ix_job_runs_job_ran_at", "job", "ran_at"),)


class SourcePage(db.Model):
    """An official page the data check job reads (step F.5).

    The job remembers a fingerprint (hash) of each page, so an unchanged page is not
    sent to the AI again. `text` keeps the page's words, to prove that every value the
    AI reports really is on the page. PDFs keep no text (we can't read them ourselves).
    """

    __tablename__ = "source_pages"

    id: Mapped[int] = mapped_column(primary_key=True)
    url: Mapped[str] = mapped_column(sa.String(500), nullable=False, unique=True)
    kind: Mapped[str] = mapped_column(sa.String(10), nullable=False)  # "html" or "pdf"
    content_hash: Mapped[str | None] = mapped_column(sa.String(64))
    text: Mapped[str | None] = mapped_column(sa.Text)
    # Records whose values the AI found on this page, all equal to ours: ["majors:12", ...]
    confirmed: Mapped[list] = mapped_column(
        JSONB, nullable=False, default=list, server_default="[]"
    )
    answered: Mapped[bool] = mapped_column(nullable=False, default=False, server_default=sa.false())
    checked_at: Mapped[datetime | None] = mapped_column(sa.DateTime(timezone=True), index=True)
    changed_at: Mapped[datetime | None] = mapped_column(sa.DateTime(timezone=True))
    message: Mapped[str | None] = mapped_column(sa.String(300))
