"""Japanese learning: study items, daily hot topics, saved words (HLD §6).

Saved words and topics are COPIES, not links. Hot topics change every day, and
a saved word must stay even after its topic is gone.
"""

from datetime import date, datetime

import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.extensions import db
from app.models.base import TimestampMixin, now_column
from app.models.enums import JpCategory, TopicStatus, VocabSource, enum_column

JLPT_LEVEL_CHECK = "BETWEEN 1 AND 5"


class JpItem(TimestampMixin, db.Model):
    """Static study content (vocab / kanji / grammar / reading) from an open dataset.

    content_json differs by category (see app/jp_content.py), e.g. vocab:
        {"word": "挑戦", "reading": "ちょうせん", "meaning_en": "challenge"}
    """

    __tablename__ = "jp_items"

    id: Mapped[int] = mapped_column(primary_key=True)
    # Fixed name from the data files, e.g. "vocab:挑戦:ちょうせん", "kanji:募",
    # "grammar:n2-niojite". `flask jp-import` uses it to find the item again (step 3.1).
    key: Mapped[str] = mapped_column(sa.String(120), nullable=False, unique=True)
    level: Mapped[int] = mapped_column(sa.SmallInteger, nullable=False)  # 3, 2, 1 (= N3, N2, N1)
    category: Mapped[JpCategory] = mapped_column(enum_column(JpCategory), nullable=False)
    title: Mapped[str] = mapped_column(sa.String(200), nullable=False)
    content_json: Mapped[dict] = mapped_column(
        JSONB, nullable=False, default=dict, server_default="{}"
    )
    sort_order: Mapped[int] = mapped_column(nullable=False, default=0, server_default="0")
    source: Mapped[str | None] = mapped_column(sa.String(200))  # dataset name, for attribution

    __table_args__ = (
        sa.Index("ix_jp_items_level_category", "level", "category", "sort_order"),
        sa.CheckConstraint(f"level {JLPT_LEVEL_CHECK}", name="level_range"),
    )


class HotTopic(TimestampMixin, db.Model):
    """3 per day, written by AI from easy-Japanese news, checked by an admin."""

    __tablename__ = "hot_topics"

    id: Mapped[int] = mapped_column(primary_key=True)
    topic_date: Mapped[date] = mapped_column(nullable=False, index=True)
    position: Mapped[int] = mapped_column(sa.SmallInteger, nullable=False)  # 1, 2, 3
    title_ja: Mapped[str] = mapped_column(sa.String(200), nullable=False)
    summary_ja: Mapped[str] = mapped_column(sa.Text, nullable=False)
    source_url: Mapped[str] = mapped_column(sa.String(500), nullable=False)
    status: Mapped[TopicStatus] = mapped_column(
        enum_column(TopicStatus),
        nullable=False,
        default=TopicStatus.DRAFT,
        server_default="draft",
    )
    approved_by: Mapped[int | None] = mapped_column(sa.ForeignKey("users.id", ondelete="SET NULL"))
    published_at: Mapped[datetime | None] = mapped_column(sa.DateTime(timezone=True))

    vocab: Mapped[list["HotTopicVocab"]] = relationship(
        back_populates="topic", cascade="all, delete-orphan", order_by="HotTopicVocab.sort_order"
    )

    __table_args__ = (
        sa.UniqueConstraint("topic_date", "position"),
        sa.CheckConstraint("position BETWEEN 1 AND 3", name="position_range"),
    )


class HotTopicVocab(db.Model):
    __tablename__ = "hot_topic_vocab"

    id: Mapped[int] = mapped_column(primary_key=True)
    topic_id: Mapped[int] = mapped_column(
        sa.ForeignKey("hot_topics.id", ondelete="CASCADE"), nullable=False, index=True
    )
    word: Mapped[str] = mapped_column(sa.String(100), nullable=False)
    reading: Mapped[str | None] = mapped_column(sa.String(100))
    meaning_en: Mapped[str | None] = mapped_column(sa.String(200))
    jlpt_level: Mapped[int | None] = mapped_column(sa.SmallInteger)
    sort_order: Mapped[int] = mapped_column(nullable=False, default=0, server_default="0")

    topic: Mapped[HotTopic] = relationship(back_populates="vocab")

    __table_args__ = (sa.CheckConstraint(f"jlpt_level {JLPT_LEVEL_CHECK}", name="level_range"),)


class SavedVocab(db.Model):
    __tablename__ = "saved_vocab"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(
        sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    word: Mapped[str] = mapped_column(sa.String(100), nullable=False)
    reading: Mapped[str] = mapped_column(
        sa.String(100), nullable=False, default="", server_default=""
    )
    meaning_en: Mapped[str | None] = mapped_column(sa.String(200))
    jlpt_level: Mapped[int | None] = mapped_column(sa.SmallInteger)
    source: Mapped[VocabSource] = mapped_column(enum_column(VocabSource), nullable=False)
    # Where it came from (copied, so it stays after the topic is gone)
    from_topic_title: Mapped[str | None] = mapped_column(sa.String(200))
    from_date: Mapped[date | None]
    jp_item_id: Mapped[int | None] = mapped_column(
        sa.ForeignKey("jp_items.id", ondelete="SET NULL")
    )
    saved_at: Mapped[datetime] = now_column(nullable=False)

    __table_args__ = (sa.UniqueConstraint("user_id", "word", "reading"),)


class SavedTopic(db.Model):
    """Added to the HLD model: the UI lets students bookmark a whole hot topic."""

    __tablename__ = "saved_topics"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(
        sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    topic_date: Mapped[date] = mapped_column(nullable=False)
    title_ja: Mapped[str] = mapped_column(sa.String(200), nullable=False)
    summary_ja: Mapped[str] = mapped_column(sa.Text, nullable=False)
    source_url: Mapped[str] = mapped_column(sa.String(500), nullable=False)
    # Copy of the topic's words: [{"word", "reading", "meaning_en", "jlpt_level"}]
    vocab_json: Mapped[list] = mapped_column(
        JSONB, nullable=False, default=list, server_default="[]"
    )
    saved_at: Mapped[datetime] = now_column(nullable=False)

    __table_args__ = (sa.UniqueConstraint("user_id", "topic_date", "title_ja"),)
