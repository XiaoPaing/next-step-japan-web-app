"""Which admission years students see, and removing older ones.

Japanese schools start in April. From January to March students apply for entry this
April; from April on, for entry next April. So in December 2026 the current admission
year is 2027.

Students see the current admission year and the year before it (its rounds are shown
as "Closed" once the deadline has passed). Older routes are hidden at once and deleted
by the nightly job (see remove_old_routes).
"""

from datetime import date

import sqlalchemy as sa

from app.extensions import db
from app.models import Admission, AuditLog, ChangeProposal
from app.models.enums import ProposalStatus
from app.timeutil import today_jst

YEARS_SHOWN = 2  # the current admission year and the one before it


def current_admission_year(today: date | None = None) -> int:
    today = today or today_jst()
    return today.year + 1 if today.month >= 4 else today.year


def oldest_shown_year(today: date | None = None) -> int:
    return current_admission_year(today) - (YEARS_SHOWN - 1)


def shown(route=Admission) -> sa.ColumnElement[bool]:
    """Condition for routes students may see. `route` is Admission or an alias of it."""
    return route.year >= oldest_shown_year()


def remove_old_routes(today: date | None = None) -> int:
    """Delete admission routes older than the years shown, with their pending changes."""
    oldest = oldest_shown_year(today)
    old = list(db.session.scalars(sa.select(Admission).where(Admission.year < oldest)))
    if not old:
        return 0
    ids = [a.id for a in old]
    db.session.execute(
        sa.delete(ChangeProposal).where(
            ChangeProposal.status == ProposalStatus.PENDING,
            ChangeProposal.target_table == "admissions",
            ChangeProposal.target_id.in_(ids),
        )
    )
    for a in old:
        db.session.add(
            AuditLog(
                admin_id=None,
                action="admission.remove_old",
                target_table="admissions",
                target_id=a.id,
                details={"major_id": a.major_id, "year": a.year, "name_ja": a.name_ja},
            )
        )
    db.session.execute(sa.delete(Admission).where(Admission.id.in_(ids)))
    db.session.commit()
    return len(ids)
