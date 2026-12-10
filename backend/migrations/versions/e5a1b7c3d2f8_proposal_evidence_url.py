"""change_proposals.evidence_url: the page where a reviewer can check the new value

Revision ID: e5a1b7c3d2f8
Revises: c4d8e2f1a9b3
Create Date: 2026-12-10
"""

import sqlalchemy as sa
from alembic import op

revision = "e5a1b7c3d2f8"
down_revision = "c4d8e2f1a9b3"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("change_proposals", sa.Column("evidence_url", sa.String(length=500), nullable=True))


def downgrade():
    op.drop_column("change_proposals", "evidence_url")
