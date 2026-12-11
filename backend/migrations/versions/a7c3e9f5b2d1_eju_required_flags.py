"""EJU required checkbox on schools and majors

Revision ID: a7c3e9f5b2d1
Revises: f6b2c8d4e1a9
Create Date: 2026-12-11
"""

import sqlalchemy as sa
from alembic import op

revision = "a7c3e9f5b2d1"
down_revision = "f6b2c8d4e1a9"
branch_labels = None
depends_on = None


def upgrade():
    for table in ("schools", "majors"):
        op.add_column(
            table,
            sa.Column("eju_required", sa.Boolean(), server_default=sa.false(), nullable=False),
        )


def downgrade():
    for table in ("schools", "majors"):
        op.drop_column(table, "eju_required")
