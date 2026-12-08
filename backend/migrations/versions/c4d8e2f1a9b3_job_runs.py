"""job_runs: results of the scheduled jobs, for the admin dashboard (step 3.5)

Revision ID: c4d8e2f1a9b3
Revises: b7e3c1d9f2a4
Create Date: 2026-12-07
"""

import sqlalchemy as sa
from alembic import op

revision = "c4d8e2f1a9b3"
down_revision = "b7e3c1d9f2a4"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "job_runs",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("job", sa.String(length=40), nullable=False),
        sa.Column("ok", sa.Boolean(), nullable=False),
        sa.Column("message", sa.String(length=1000), nullable=False),
        sa.Column(
            "ran_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
    )
    op.create_index("ix_job_runs_job_ran_at", "job_runs", ["job", "ran_at"])


def downgrade():
    op.drop_index("ix_job_runs_job_ran_at", table_name="job_runs")
    op.drop_table("job_runs")
