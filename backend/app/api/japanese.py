"""Japanese learning, public part (HLD M6). Guests can use it.

    GET /api/v1/jp/hot-topics?date=2026-12-02   today's 3 hot topics with their words
    GET /api/v1/jp/items?level=N2&category=vocab&q=   study items, page by page (step 3.1)
    GET /api/v1/jp/summary                       how many items per level and category

The study items come from backend/data/japanese (`flask jp-import`, see app/jp_content.py).
"""

from datetime import date

import sqlalchemy as sa
from flask_smorest import Blueprint
from marshmallow import Schema, fields, validate
from sqlalchemy.orm import selectinload

from app.catalog import like_pattern
from app.extensions import db
from app.hot_topics import source_name
from app.models import HotTopic, JpItem
from app.models.enums import JpCategory, TopicStatus
from app.pagination import PaginationArgs, page_response, paged_schema
from app.schemas.fields import JlptLevel
from app.timeutil import today_jst

blp = Blueprint("japanese", __name__, url_prefix="/api/v1/jp", description="Japanese learning")


class HotTopicArgs(Schema):
    date = fields.Date(
        metadata={"description": "Day (Japan time). Default: today, or the latest day with topics."}
    )


class VocabSchema(Schema):
    id = fields.Integer(metadata={"description": "Use it to save the word (step 3.2)"})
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
    source_name = fields.Function(
        lambda topic: source_name(topic.source_url),
        metadata={"description": "Who published the news, for the credit line"},
    )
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


# --- Study items (step 3.1) ---

CATEGORIES = [c.value for c in JpCategory]
STUDY_LEVELS = (3, 2, 1)  # N3, N2, N1 (the order the page shows them)


class JpItemArgs(PaginationArgs):
    level = JlptLevel(metadata={"description": "N3, N2 or N1"})
    category = fields.String(validate=validate.OneOf(CATEGORIES))
    q = fields.String(
        validate=validate.Length(max=100),
        metadata={"description": "Search the word, reading or English meaning"},
    )


class JpItemSchema(Schema):
    id = fields.Integer()
    level = JlptLevel()
    category = fields.String()
    title = fields.String()
    content = fields.Dict(attribute="content_json")
    source = fields.String(allow_none=True)


JpItemPageSchema = paged_schema(JpItemSchema, "JpItemPage")


@blp.route("/items")
@blp.arguments(JpItemArgs, location="query")
@blp.response(200, JpItemPageSchema)
def list_items(args):
    """Study items (vocab, kanji, grammar, reading), easiest level first"""
    query = sa.select(JpItem)
    if args.get("level"):
        query = query.where(JpItem.level == args["level"])
    if args.get("category"):
        query = query.where(JpItem.category == args["category"])
    if q := (args.get("q") or "").strip():
        pattern = like_pattern(q)
        content = JpItem.content_json
        searched = [
            JpItem.title,  # word, kanji, grammar pattern or reading title
            content["reading"].astext,
            content["meaning_en"].astext,
            content["title_en"].astext,
            sa.cast(content["meanings"], sa.Text),  # kanji: a list of meanings
            sa.cast(content["on"], sa.Text),
            sa.cast(content["kun"], sa.Text),
        ]
        query = query.where(sa.or_(*(col.ilike(pattern, escape="\\") for col in searched)))
    total = db.session.scalar(sa.select(sa.func.count()).select_from(query.subquery()))
    items = db.session.scalars(
        query.order_by(JpItem.level.desc(), JpItem.category, JpItem.sort_order, JpItem.id)
        .offset((args["page"] - 1) * args["per_page"])
        .limit(args["per_page"])
    ).all()
    return page_response(items, total, args["page"], args["per_page"])


class LevelSummarySchema(Schema):
    level = JlptLevel()
    counts = fields.Dict(keys=fields.String(), values=fields.Integer())


@blp.route("/summary")
@blp.response(200, LevelSummarySchema(many=True))
def summary():
    """Number of study items per level and category (for the level switch and tabs)"""
    rows = db.session.execute(
        sa.select(JpItem.level, JpItem.category, sa.func.count()).group_by(
            JpItem.level, JpItem.category
        )
    ).all()
    counts = {(level, str(category)): n for level, category, n in rows}
    return [
        {"level": level, "counts": {c: counts.get((level, c), 0) for c in CATEGORIES}}
        for level in STUDY_LEVELS
    ]
