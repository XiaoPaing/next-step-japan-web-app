"""Read-only queries for the public catalog (schools, majors, scholarships).

Students only ever see records with status "published" (HLD F2 step 2).
"""

import sqlalchemy as sa

from app.models.enums import PublishStatus


def published(model) -> sa.ColumnElement[bool]:
    return model.status == PublishStatus.PUBLISHED


def like_pattern(text: str) -> str:
    """'%text%' for ILIKE, with %, _ and \\ in the user's text treated as normal letters."""
    escaped = text.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    return f"%{escaped}%"
