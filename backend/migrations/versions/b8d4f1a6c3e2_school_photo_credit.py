"""Photo credit on schools (photographer and licence of a free photo)

Revision ID: b8d4f1a6c3e2
Revises: a7c3e9f5b2d1
Create Date: 2026-12-21
"""

import sqlalchemy as sa
from alembic import op

revision = "b8d4f1a6c3e2"
down_revision = "a7c3e9f5b2d1"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("schools", sa.Column("photo_credit", sa.String(200), nullable=True))


def downgrade():
    op.drop_column("schools", "photo_credit")
