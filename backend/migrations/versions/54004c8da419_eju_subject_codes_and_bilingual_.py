"""eju subject codes and bilingual scholarship tags

Revision ID: 54004c8da419
Revises: a0f3816b0c2c
Create Date: 2026-11-30 13:28:46.306052

"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision = '54004c8da419'
down_revision = 'a0f3816b0c2c'
branch_labels = None
depends_on = None


# EJU subject names used before this migration -> their new codes.
OLD_SUBJECTS = {
    "Japanese as a Foreign Language": "japanese",
    "Science": "science",
    "Japan and the World": "japan_and_world",
    "Mathematics Course 1": "math1",
    "Mathematics Course 2": "math2",
}
ALLOWED = ", ".join(f"'{code}'" for code in OLD_SUBJECTS.values())


def upgrade():
    # Written by hand (step 1.7).
    # 1. Scholarship tags in both languages. RENAME keeps the existing English tags
    #    (Alembic suggested drop + add, which would have deleted them).
    with op.batch_alter_table("scholarships", schema=None) as batch_op:
        batch_op.alter_column("tags", new_column_name="tags_en")
        batch_op.add_column(
            sa.Column(
                "tags_ja",
                postgresql.ARRAY(sa.String(length=50)),
                server_default="{}",
                nullable=False,
            )
        )

    # 2. EJU subjects become codes. Convert data written with the old English names...
    for old, new in OLD_SUBJECTS.items():
        op.execute(
            sa.text(
                "UPDATE admissions SET eju_subjects = array_replace(eju_subjects, :old, :new)"
            ).bindparams(old=old, new=new)
        )
    # ...then only allow the codes from now on.
    op.create_check_constraint(
        op.f("ck_admissions_eju_subjects_allowed"),
        "admissions",
        f"eju_subjects <@ ARRAY[{ALLOWED}]::varchar[]",
    )


def downgrade():
    op.drop_constraint(op.f("ck_admissions_eju_subjects_allowed"), "admissions", type_="check")
    for old, new in OLD_SUBJECTS.items():
        op.execute(
            sa.text(
                "UPDATE admissions SET eju_subjects = array_replace(eju_subjects, :new, :old)"
            ).bindparams(old=old, new=new)
        )
    with op.batch_alter_table("scholarships", schema=None) as batch_op:
        batch_op.drop_column("tags_ja")
        batch_op.alter_column("tags_en", new_column_name="tags")
