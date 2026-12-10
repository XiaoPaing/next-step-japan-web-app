"""Record each scheduled job run, so admins see problems on the dashboard (step 3.5)."""

import sqlalchemy as sa

from app.extensions import db
from app.models import JobRun

JOBS = ("daily_reminders", "hot_topics", "publish_hot_topics", "data_check")
KEEP = 500  # older runs are removed, the table stays small


def record(job: str, ok: bool, message: str) -> None:
    db.session.add(JobRun(job=job, ok=ok, message=message[:1000]))
    db.session.flush()
    oldest_kept = db.session.scalar(
        sa.select(JobRun.id).order_by(JobRun.id.desc()).offset(KEEP).limit(1)
    )
    if oldest_kept is not None:
        db.session.execute(sa.delete(JobRun).where(JobRun.id <= oldest_kept))
    db.session.commit()
