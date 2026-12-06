"""jp_items.key: a fixed name for each study item (step 3.1)

Revision ID: b7e3c1d9f2a4
Revises: 54004c8da419
Create Date: 2026-12-04 12:00:00

Existing rows (the old sample items) get "sample:<id>". `flask jp-import`
removes them, because they are not in the data files.
"""
from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision = 'b7e3c1d9f2a4'
down_revision = '54004c8da419'
branch_labels = None
depends_on = None


def upgrade():
    op.add_column('jp_items', sa.Column('key', sa.String(length=120), nullable=True))
    op.execute("UPDATE jp_items SET key = 'sample:' || id")
    op.alter_column('jp_items', 'key', nullable=False)
    op.create_unique_constraint(op.f('uq_jp_items_key'), 'jp_items', ['key'])


def downgrade():
    op.drop_constraint(op.f('uq_jp_items_key'), 'jp_items', type_='unique')
    op.drop_column('jp_items', 'key')
