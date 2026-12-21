"""Majors: "若干名" quota and numbers that are for the whole faculty

Revision ID: c9e5a2b7d4f1
Revises: b8d4f1a6c3e2
Create Date: 2026-12-21
"""

import sqlalchemy as sa
from alembic import op

revision = "c9e5a2b7d4f1"
down_revision = "b8d4f1a6c3e2"
branch_labels = None
depends_on = None

COLUMNS = ("intl_quota_few", "intl_quota_whole_faculty", "capacity_whole_faculty")


def upgrade():
    for name in COLUMNS:
        op.add_column(
            "majors", sa.Column(name, sa.Boolean(), server_default=sa.false(), nullable=False)
        )


def downgrade():
    for name in COLUMNS:
        op.drop_column("majors", name)
