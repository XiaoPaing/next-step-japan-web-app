"""Reminder settings, unsubscribe and the daily job (HLD M4, flow F3).

GET   /api/v1/me/notifications            my reminder settings
PATCH /api/v1/me/notifications            change them
POST  /api/v1/notifications/unsubscribe   ?token=...  stop all emails (link in every email)
POST  /internal/jobs/daily-reminders      the scheduler calls this at 08:00 JST
POST  /internal/jobs/hot-topics           05:00 JST: AI drafts today's hot topics (step 3.3)
POST  /internal/jobs/publish-hot-topics   07:00 JST: publish drafts nobody checked
                                          (all jobs need the X-Job-Secret header)
"""

import hmac
from datetime import date

from flask import current_app, request
from flask_smorest import Blueprint
from marshmallow import Schema, ValidationError, fields, validate, validates

from app import hot_topics, notifications
from app.auth import AUTH_DOC, current_user, login_required
from app.auth.tokens import LinkTokenError, read_unsubscribe_token
from app.errors import APIError
from app.extensions import db, limiter
from app.notifications import ALLOWED_DAYS

blp = Blueprint("notifications", __name__, url_prefix="/api/v1", description="Reminder emails")
jobs = Blueprint("jobs", __name__, url_prefix="/internal/jobs", description="Scheduled jobs")


class DaysList(fields.List):
    def __init__(self, **kwargs):
        super().__init__(fields.Integer(validate=validate.OneOf(ALLOWED_DAYS)), **kwargs)


class NotificationSettingsSchema(Schema):
    email_enabled = fields.Boolean()
    remind_open_campus_days = DaysList(
        metadata={"description": f"Days before, from {ALLOWED_DAYS}"}
    )
    remind_deadline_days = DaysList()
    notify_data_change = fields.Boolean()

    @validates("remind_open_campus_days")
    def _unique_oc(self, value, **kwargs):
        if len(set(value)) != len(value):
            raise ValidationError("Each number only once.")

    @validates("remind_deadline_days")
    def _unique_dl(self, value, **kwargs):
        if len(set(value)) != len(value):
            raise ValidationError("Each number only once.")


class UnsubscribeArgs(Schema):
    token = fields.String(required=True)


class UnsubscribeResultSchema(Schema):
    email_enabled = fields.Boolean()


class JobArgs(Schema):
    date = fields.Date(
        metadata={"description": "Run as if today were this day (default: today, JST)"}
    )


class JobResultSchema(Schema):
    users_emailed = fields.Integer()
    reminders = fields.Integer()
    errors = fields.Integer()
    details = fields.List(fields.String())


@blp.route("/me/notifications", methods=["GET"])
@blp.doc(**AUTH_DOC)
@blp.response(200, NotificationSettingsSchema)
@login_required
def get_settings():
    """My reminder settings"""
    settings = notifications.settings_for(current_user())
    db.session.commit()
    return settings


@blp.route("/me/notifications", methods=["PATCH"])
@blp.doc(**AUTH_DOC)
@blp.arguments(NotificationSettingsSchema(partial=True))
@blp.response(200, NotificationSettingsSchema)
@login_required
def update_settings(data):
    """Change my reminder settings"""
    settings = notifications.settings_for(current_user())
    for key, value in data.items():
        setattr(settings, key, sorted(value, reverse=True) if key.startswith("remind_") else value)
    db.session.commit()
    return settings


@blp.route("/notifications/unsubscribe", methods=["POST"])
@blp.arguments(UnsubscribeArgs, location="query")
@blp.response(200, UnsubscribeResultSchema)
@limiter.limit("20 per minute")
def unsubscribe(args):
    """Stop all emails (the link in every email; also Gmail's one-click button)"""
    try:
        user = read_unsubscribe_token(args["token"])
    except LinkTokenError as error:
        raise APIError(400, error.code, error.message) from None
    notifications.unsubscribe(user)
    return {"email_enabled": False}


def check_job_secret() -> None:
    """Only the scheduler knows the secret. Anyone else gets 404."""
    secret = current_app.config["JOB_SECRET"]
    given = request.headers.get("X-Job-Secret", "")
    # compare_digest takes the same time for every wrong guess (no timing hints).
    if not secret or not hmac.compare_digest(secret.encode(), given.encode()):
        raise APIError(404, "not_found", "Not found.")  # don't even admit the job exists


@jobs.route("/daily-reminders", methods=["POST"])
@jobs.arguments(JobArgs, location="query")
@jobs.response(200, JobResultSchema)
def daily_reminders(args):
    """Send today's reminder emails (scheduler only)"""
    check_job_secret()
    today: date | None = args.get("date")
    return notifications.daily_reminders(today)


class HotTopicJobSchema(Schema):
    ok = fields.Boolean(metadata={"description": "false = something went wrong (see message)"})
    created = fields.Integer()
    published = fields.Integer()
    message = fields.String()


@jobs.route("/hot-topics", methods=["POST"])
@jobs.arguments(JobArgs, location="query")
@jobs.response(200, HotTopicJobSchema)
def hot_topics_job(args):
    """Draft today's 3 hot topics with AI (scheduler only, 05:00 JST)"""
    check_job_secret()
    return hot_topics.generate(args.get("date"))


class HeadlineSchema(Schema):
    title = fields.String(required=True, validate=validate.Length(min=1, max=500))
    url = fields.String(required=True, validate=validate.Length(min=1, max=500))
    published = fields.Date(allow_none=True)


class PrepareSchema(Schema):
    ok = fields.Boolean()
    action = fields.String(metadata={"description": '"ask_ai" or "done"'})
    date = fields.Date()
    message = fields.String()
    model = fields.String()
    request = fields.Dict(metadata={"description": "The body to send to Gemini"})
    headlines = fields.List(fields.Nested(HeadlineSchema))


class AnswerSchema(Schema):
    date = fields.Date(required=True)
    headlines = fields.List(
        fields.Nested(HeadlineSchema), required=True, validate=validate.Length(min=1, max=30)
    )
    gemini = fields.Dict(required=True, metadata={"description": "Gemini's full response"})


@jobs.route("/hot-topics/prepare", methods=["POST"])
@jobs.arguments(JobArgs, location="query")
@jobs.response(200, PrepareSchema)
def prepare_hot_topics_job(args):
    """05:00 step 1 (AI_PROVIDER=github): the headlines and request for Gemini"""
    check_job_secret()
    return hot_topics.prepare(args.get("date"))


@jobs.route("/hot-topics/answer", methods=["POST"])
@jobs.arguments(AnswerSchema)
@jobs.response(200, HotTopicJobSchema)
def hot_topics_answer_job(body):
    """05:00 step 2 (AI_PROVIDER=github): check Gemini's answer and save drafts"""
    check_job_secret()
    return hot_topics.save_answer(body["date"], body["headlines"], body["gemini"])


@jobs.route("/publish-hot-topics", methods=["POST"])
@jobs.arguments(JobArgs, location="query")
@jobs.response(200, HotTopicJobSchema)
def publish_hot_topics_job(args):
    """Publish today's drafts that no admin checked (scheduler only, 07:00 JST)"""
    check_job_secret()
    return hot_topics.publish_drafts(args.get("date"))
