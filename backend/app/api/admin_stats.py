"""Admin dashboard numbers (HLD M9, step 3.5).

    GET /api/v1/admin/stats   users, activity, published data, records not checked
                              for 90+ days, and the scheduled jobs' last runs/errors

Stale records (HLD §13 "Keeping it fresh"): published records whose
last_verified_at is empty or older than 90 days. Past open campus events don't
count: nobody needs them checked anymore.
"""

from datetime import timedelta

import sqlalchemy as sa
from flask_smorest import Blueprint
from marshmallow import Schema, fields

from app import jobs
from app.auth import AUTH_DOC, admin_required
from app.catalog import published
from app.comments import open_report_count
from app.extensions import db
from app.models import (
    Admission,
    Comment,
    Favorite,
    JobRun,
    Major,
    OpenCampusEvent,
    SavedVocab,
    Scholarship,
    School,
    User,
)
from app.models.enums import CommentStatus, Role
from app.timeutil import now_utc

blp = Blueprint("admin_stats", __name__, url_prefix="/api/v1/admin", description="Admin: dashboard")

STALE_DAYS = 90
STALE_LIST = 50  # oldest first


class StaleItem(Schema):
    kind = fields.String(
        metadata={"description": "schools / majors / admissions / events / scholarships"}
    )
    id = fields.Integer()
    name = fields.String()
    last_verified_at = fields.DateTime(
        allow_none=True, metadata={"description": "Empty = never checked"}
    )
    edit_path = fields.String()


class StaleSchema(Schema):
    total = fields.Integer()
    by_kind = fields.Dict(keys=fields.String(), values=fields.Integer())
    items = fields.List(fields.Nested(StaleItem))


class JobStatusSchema(Schema):
    job = fields.String()
    last_run_at = fields.DateTime(allow_none=True)
    last_ok = fields.Boolean(allow_none=True)
    last_message = fields.String(allow_none=True)
    failures_7d = fields.Integer()


class FailureSchema(Schema):
    job = fields.String()
    message = fields.String()
    ran_at = fields.DateTime()


class StatsSchema(Schema):
    users = fields.Dict(keys=fields.String(), values=fields.Integer())
    activity = fields.Dict(keys=fields.String(), values=fields.Integer())
    catalog = fields.Dict(keys=fields.String(), values=fields.Integer())
    stale = fields.Nested(StaleSchema)
    jobs = fields.List(fields.Nested(JobStatusSchema))
    recent_failures = fields.List(fields.Nested(FailureSchema))


def _count(query) -> int:
    return db.session.scalar(sa.select(sa.func.count()).select_from(query.subquery()))


def _stale_queries(cutoff):
    """kind -> query of (id, name, last_verified_at) for stale published records."""

    def old(model):
        return sa.or_(model.last_verified_at.is_(None), model.last_verified_at < cutoff)

    return {
        "schools": sa.select(School.id, School.name_ja, School.last_verified_at).where(
            published(School), old(School)
        ),
        "majors": sa.select(
            Major.id, (School.name_ja + " / " + Major.name_ja), Major.last_verified_at
        )
        .join(School, School.id == Major.school_id)
        .where(published(Major), old(Major)),
        "admissions": sa.select(
            Admission.id,
            School.name_ja
            + " / "
            + Major.name_ja
            + " · "
            + sa.cast(Admission.year, sa.String)
            + " "
            + Admission.name_ja,
            Admission.last_verified_at,
        )
        .join(Major, Major.id == Admission.major_id)
        .join(School, School.id == Major.school_id)
        .where(published(Admission), old(Admission)),
        "events": sa.select(
            OpenCampusEvent.id,
            School.name_ja + " · " + OpenCampusEvent.title_ja,
            OpenCampusEvent.last_verified_at,
        )
        .join(School, School.id == OpenCampusEvent.school_id)
        .where(
            published(OpenCampusEvent),
            old(OpenCampusEvent),
            OpenCampusEvent.start_at >= now_utc(),
        ),
        "scholarships": sa.select(
            Scholarship.id, Scholarship.name_ja, Scholarship.last_verified_at
        ).where(published(Scholarship), old(Scholarship)),
    }


def stale_records() -> dict:
    cutoff = now_utc() - timedelta(days=STALE_DAYS)
    by_kind, items = {}, []
    for kind, query in _stale_queries(cutoff).items():
        by_kind[kind] = _count(query)
        # Never checked first, then the oldest check.
        oldest = query.order_by(sa.literal_column("3").asc().nulls_first()).limit(STALE_LIST)
        for record_id, name, checked in db.session.execute(oldest):
            items.append(
                {
                    "kind": kind,
                    "id": record_id,
                    "name": name,
                    "last_verified_at": checked,
                    "edit_path": f"/admin/{kind}/{record_id}",
                }
            )
    items.sort(key=lambda i: (i["last_verified_at"] is not None, i["last_verified_at"] or 0))
    return {"total": sum(by_kind.values()), "by_kind": by_kind, "items": items[:STALE_LIST]}


def job_status() -> tuple[list[dict], list[JobRun]]:
    week_ago = now_utc() - timedelta(days=7)
    status = []
    for job in jobs.JOBS:
        last = db.session.scalar(
            sa.select(JobRun).where(JobRun.job == job).order_by(JobRun.ran_at.desc()).limit(1)
        )
        failures = _count(
            sa.select(JobRun.id).where(JobRun.job == job, ~JobRun.ok, JobRun.ran_at >= week_ago)
        )
        status.append(
            {
                "job": job,
                "last_run_at": last.ran_at if last else None,
                "last_ok": last.ok if last else None,
                "last_message": last.message if last else None,
                "failures_7d": failures,
            }
        )
    recent = db.session.scalars(
        sa.select(JobRun)
        .where(~JobRun.ok, JobRun.ran_at >= now_utc() - timedelta(days=14))
        .order_by(JobRun.ran_at.desc())
        .limit(10)
    ).all()
    return status, list(recent)


@blp.route("/stats")
@blp.doc(**AUTH_DOC)
@blp.response(200, StatsSchema)
@admin_required
def stats():
    """Dashboard numbers: users, activity, data, stale records, job runs"""
    week_ago = now_utc() - timedelta(days=7)
    job_rows, failures = job_status()
    return {
        "users": {
            "total": _count(sa.select(User.id)),
            "active": _count(sa.select(User.id).where(User.is_active)),
            "admins": _count(sa.select(User.id).where(User.role == Role.ADMIN, User.is_active)),
            "verified": _count(sa.select(User.id).where(User.email_verified)),
            "new_7d": _count(sa.select(User.id).where(User.created_at >= week_ago)),
        },
        "activity": {
            "favorites": _count(sa.select(Favorite.id)),
            "saved_words": _count(sa.select(SavedVocab.id)),
            "comments": _count(
                sa.select(Comment.id).where(Comment.status == CommentStatus.VISIBLE)
            ),
            "comments_7d": _count(
                sa.select(Comment.id).where(
                    Comment.status == CommentStatus.VISIBLE, Comment.created_at >= week_ago
                )
            ),
            "open_reports": open_report_count(),
        },
        "catalog": {
            "schools": _count(sa.select(School.id).where(published(School))),
            "majors": _count(sa.select(Major.id).where(published(Major))),
            "scholarships": _count(sa.select(Scholarship.id).where(published(Scholarship))),
            "upcoming_events": _count(
                sa.select(OpenCampusEvent.id).where(
                    published(OpenCampusEvent), OpenCampusEvent.start_at >= now_utc()
                )
            ),
        },
        "stale": stale_records(),
        "jobs": job_rows,
        "recent_failures": failures,
    }
