"""Admin: daily hot topics (HLD M9 + F5, step 3.3). Admins only.

GET    /api/v1/admin/hot-topics?date=2026-12-07    the day's topics (drafts too)
POST   /api/v1/admin/hot-topics                    write a topic by hand (draft)
PATCH  /api/v1/admin/hot-topics/{id}               edit title, summary, link, words
POST   /api/v1/admin/hot-topics/{id}/publish       show it to everyone
POST   /api/v1/admin/hot-topics/{id}/unpublish     back to draft (hidden)
DELETE /api/v1/admin/hot-topics/{id}
POST   /api/v1/admin/hot-topics/generate           {date}: let the AI draft the day now

Every change is written to the audit log.
"""

from datetime import date

import sqlalchemy as sa
from flask import current_app
from flask_smorest import Blueprint
from marshmallow import Schema, fields, validate

from app import hot_topics
from app.admin.changes import audit
from app.ai import ai_enabled
from app.auth import AUTH_DOC, admin_required, current_user
from app.errors import APIError
from app.extensions import db
from app.models import HotTopic, HotTopicVocab
from app.models.enums import TopicStatus
from app.schemas.fields import JlptLevel
from app.timeutil import now_utc, today_jst

blp = Blueprint(
    "admin_hot_topics", __name__, url_prefix="/api/v1/admin/hot-topics", description="Admin"
)

MAX_PER_DAY = 3


class VocabIn(Schema):
    word = fields.String(required=True, validate=validate.Length(min=1, max=100))
    reading = fields.String(load_default=None, allow_none=True, validate=validate.Length(max=100))
    meaning_en = fields.String(
        load_default=None, allow_none=True, validate=validate.Length(max=200)
    )
    jlpt_level = JlptLevel(load_default=None, allow_none=True)


class TopicIn(Schema):
    topic_date = fields.Date(required=True)
    title_ja = fields.String(required=True, validate=validate.Length(min=1, max=200))
    summary_ja = fields.String(required=True, validate=validate.Length(min=1, max=1000))
    source_url = fields.Url(
        required=True, schemes={"http", "https"}, validate=validate.Length(max=500)
    )
    vocab = fields.List(fields.Nested(VocabIn), load_default=list, validate=validate.Length(max=15))


class TopicPatch(TopicIn):
    class Meta:
        exclude = ("topic_date",)


class VocabOut(Schema):
    id = fields.Integer()
    word = fields.String()
    reading = fields.String(allow_none=True)
    meaning_en = fields.String(allow_none=True)
    jlpt_level = JlptLevel(allow_none=True)


class TopicOut(Schema):
    id = fields.Integer()
    topic_date = fields.Date()
    position = fields.Integer()
    title_ja = fields.String()
    summary_ja = fields.String()
    source_url = fields.String()
    status = fields.String()
    published_at = fields.DateTime(allow_none=True)
    vocab = fields.List(fields.Nested(VocabOut))


class DayArgs(Schema):
    date = fields.Date(metadata={"description": "Default: today (Japan time)"})


class DayOut(Schema):
    date = fields.Date()
    ai_enabled = fields.Boolean(metadata={"description": "Can this server draft with AI now?"})
    ai_provider = fields.String(metadata={"description": "none / gemini / github"})
    workflow_url = fields.String(
        allow_none=True, metadata={"description": "GitHub page to run the AI (github mode)"}
    )
    topics = fields.List(fields.Nested(TopicOut))


class GenerateIn(Schema):
    date = fields.Date(load_default=None)


class GenerateOut(Schema):
    ok = fields.Boolean()
    created = fields.Integer()
    message = fields.String()


def _get(topic_id: int) -> HotTopic:
    topic = db.session.get(HotTopic, topic_id)
    if topic is None:
        raise APIError(404, "not_found", "Topic not found.")
    return topic


def _set_vocab(topic: HotTopic, words: list[dict]) -> None:
    topic.vocab = [HotTopicVocab(sort_order=n, **w) for n, w in enumerate(words, start=1)]


@blp.route("", methods=["GET"])
@blp.doc(**AUTH_DOC)
@blp.arguments(DayArgs, location="query")
@blp.response(200, DayOut)
@admin_required
def list_topics(args):
    """The day's topics, drafts included"""
    day = args.get("date") or today_jst()
    provider = current_app.config["AI_PROVIDER"]
    return {
        "date": day,
        "ai_enabled": ai_enabled(),
        "ai_provider": provider,
        "workflow_url": current_app.config["AI_WORKFLOW_URL"] if provider == "github" else None,
        "topics": hot_topics.topics_on(day),
    }


@blp.route("", methods=["POST"])
@blp.doc(**AUTH_DOC)
@blp.arguments(TopicIn)
@blp.response(201, TopicOut)
@admin_required
def create_topic(data):
    """Write a topic by hand (saved as a draft)"""
    taken = {t.position for t in hot_topics.topics_on(data["topic_date"])}
    free = [p for p in range(1, MAX_PER_DAY + 1) if p not in taken]
    if not free:
        raise APIError(409, "topics_full", f"A day has at most {MAX_PER_DAY} topics.")
    words = data.pop("vocab")
    topic = HotTopic(position=free[0], status=TopicStatus.DRAFT, **data)
    _set_vocab(topic, words)
    db.session.add(topic)
    db.session.flush()
    audit(current_user(), "create", "hot_topics", topic.id, title=topic.title_ja)
    db.session.commit()
    return topic


@blp.route("/<int:topic_id>", methods=["PATCH"])
@blp.doc(**AUTH_DOC)
@blp.arguments(TopicPatch(partial=True))
@blp.response(200, TopicOut)
@admin_required
def edit_topic(data, topic_id: int):
    """Edit a topic. `vocab`, if sent, replaces all its words."""
    topic = _get(topic_id)
    if "vocab" in data:
        _set_vocab(topic, data.pop("vocab"))
    for key, value in data.items():
        setattr(topic, key, value)
    audit(current_user(), "update", "hot_topics", topic.id, fields=sorted(data))
    db.session.commit()
    return topic


@blp.route("/<int:topic_id>/publish", methods=["POST"])
@blp.doc(**AUTH_DOC)
@blp.response(200, TopicOut)
@admin_required
def publish_topic(topic_id: int):
    """Show the topic to everyone"""
    topic = _get(topic_id)
    topic.status = TopicStatus.PUBLISHED
    topic.published_at = now_utc()
    topic.approved_by = current_user().id
    audit(current_user(), "publish", "hot_topics", topic.id)
    db.session.commit()
    return topic


@blp.route("/<int:topic_id>/unpublish", methods=["POST"])
@blp.doc(**AUTH_DOC)
@blp.response(200, TopicOut)
@admin_required
def unpublish_topic(topic_id: int):
    """Hide the topic again (back to draft)"""
    topic = _get(topic_id)
    topic.status = TopicStatus.DRAFT
    topic.published_at = None
    audit(current_user(), "unpublish", "hot_topics", topic.id)
    db.session.commit()
    return topic


@blp.route("/<int:topic_id>", methods=["DELETE"])
@blp.doc(**AUTH_DOC)
@blp.response(204)
@admin_required
def delete_topic(topic_id: int):
    """Delete a topic (saved words from it stay: they are copies)"""
    topic = _get(topic_id)
    audit(current_user(), "delete", "hot_topics", topic.id, title=topic.title_ja)
    db.session.delete(topic)
    db.session.commit()


@blp.route("/generate", methods=["POST"])
@blp.doc(**AUTH_DOC)
@blp.arguments(GenerateIn)
@blp.response(200, GenerateOut)
@admin_required
def generate_topics(data):
    """Let the AI draft the day's topics now (only when the day has none yet)"""
    day: date = data.get("date") or today_jst()
    result = hot_topics.generate(day)
    if result.created:
        audit(current_user(), "generate", "hot_topics", None, date=day.isoformat())
        db.session.commit()
    return result


def drafts_today() -> int:
    """For the admin sidebar badge."""
    return db.session.scalar(
        sa.select(sa.func.count()).where(
            HotTopic.topic_date == today_jst(), HotTopic.status == TopicStatus.DRAFT
        )
    )
