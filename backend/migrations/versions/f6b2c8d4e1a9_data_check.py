"""Data check job (step F.5): source_pages table, change_proposals.evidence_quote

Revision ID: f6b2c8d4e1a9
Revises: e5a1b7c3d2f8
Create Date: 2026-12-10
"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "f6b2c8d4e1a9"
down_revision = "e5a1b7c3d2f8"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column(
        "change_proposals", sa.Column("evidence_quote", sa.String(length=500), nullable=True)
    )
    op.create_table(
        "source_pages",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("url", sa.String(length=500), nullable=False, unique=True),
        sa.Column("kind", sa.String(length=10), nullable=False),
        sa.Column("content_hash", sa.String(length=64), nullable=True),
        sa.Column("text", sa.Text(), nullable=True),
        sa.Column("confirmed", postgresql.JSONB(), server_default="[]", nullable=False),
        sa.Column("answered", sa.Boolean(), server_default=sa.false(), nullable=False),
        sa.Column("checked_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("changed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("message", sa.String(length=300), nullable=True),
    )
    op.create_index("ix_source_pages_checked_at", "source_pages", ["checked_at"])


def downgrade():
    op.drop_index("ix_source_pages_checked_at", table_name="source_pages")
    op.drop_table("source_pages")
    op.drop_column("change_proposals", "evidence_quote")
