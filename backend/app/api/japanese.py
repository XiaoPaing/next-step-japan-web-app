"""Japanese learning, public part (HLD M6). Guests can use it.

    GET /api/v1/jp/hot-topics?date=2026-12-02   today's 3 hot topics with their words

Step 1.11 adds this for the landing page; Phase 3 adds study items and saving words.
"""

from datetime import date

import sqlalchemy as sa
from flask_smorest import Blueprint
from marshmallow import Schema, fields
from sqlalchemy.orm import selectinload

from app.extensions import db
from app.models import HotTopic
from app.models.enums import TopicStatus
from app.schemas.fields import JlptLevel
from app.timeutil import today_jst

blp = Blueprint("japanese", __name__, url_prefix="/api/v1/jp", description="Japanese learning")


class HotTopicArgs(Schema):
    date = fields.Date(
        metadata={"description": "Day (Japan time). Default: today, or the latest day with topics."}
    )


class VocabSchema(Schema):
    word = fields.String()
    reading = fields.String(allow_none=True)
    meaning_en = fields.String(allow_none=True)
    jlpt_level = JlptLevel(allow_none=True)


class HotTopicSchema(Schema):
    id = fields.Integer()
    topic_date = fields.Date()
    position = fields.Integer()
    title_ja = fields.String()
    summary_ja = fields.String()
    source_url = fields.String()
    vocab = fields.List(fields.Nested(VocabSchema))


@blp.route("/hot-topics")
@blp.arguments(HotTopicArgs, location="query")
@blp.response(200, HotTopicSchema(many=True))
def hot_topics(args):
    """Published hot topics for one day (up to 3)"""
    day: date | None = args.get("date")
    published = HotTopic.status == TopicStatus.PUBLISHED
    if day is None:
        # Today's topics; if none are published yet (e.g. early morning), the latest day's.
        day = db.session.scalar(
            sa.select(sa.func.max(HotTopic.topic_date)).where(
                published, HotTopic.topic_date <= today_jst()
            )
        )
        if day is None:
            return []
    return db.session.scalars(
        sa.select(HotTopic)
        .where(published, HotTopic.topic_date == day)
        .options(selectinload(HotTopic.vocab))
        .order_by(HotTopic.position)
    ).all()
