"""Saved words (HLD M6, step 3.2): a student's own word list, for review.

A saved word is a COPY (word, reading, meaning), not a link, so it stays when the
study data is updated or tomorrow's hot topics replace today's.

Students save from:
    a study item   (vocab or kanji, by jp_items.id)
    a hot topic    (one of its words, by hot_topic_vocab.id; only published topics)
The server copies the text itself, so nobody can save made-up content.
"""

import sqlalchemy as sa
from sqlalchemy.exc import IntegrityError

from app.errors import APIError
from app.extensions import db
from app.models import HotTopicVocab, JpItem, SavedVocab, User
from app.models.enums import JpCategory, TopicStatus, VocabSource

MAX_SAVED_WORDS = 2000  # per user; plenty for JLPT N1, but stops abuse


def _cut(text: str, length: int) -> str:
    return text if len(text) <= length else text[: length - 1] + "…"


def _copy_from_item(item: JpItem) -> dict:
    content = item.content_json
    if item.category == JpCategory.VOCAB:
        word, reading, meaning = content["word"], content.get("reading", ""), content["meaning_en"]
    elif item.category == JpCategory.KANJI:
        word = content["kanji"]
        reading = "、".join(content.get("on", []) + content.get("kun", []))
        meaning = "; ".join(content.get("meanings", []))
    else:
        raise APIError(422, "not_saveable", "Only words and kanji can be saved.")
    return {
        "word": _cut(word, 100),
        "reading": _cut(reading, 100),
        "meaning_en": _cut(meaning, 200),
        "jlpt_level": item.level,
        "source": VocabSource.STUDY,
        "jp_item_id": item.id,
    }


def _copy_from_topic(vocab: HotTopicVocab) -> dict:
    topic = vocab.topic
    return {
        "word": vocab.word,
        "reading": vocab.reading or "",
        "meaning_en": vocab.meaning_en,
        "jlpt_level": vocab.jlpt_level,
        "source": VocabSource.HOT_TOPIC,
        "from_topic_title": topic.title_ja,
        "from_date": topic.topic_date,
    }


def save(
    user: User, jp_item_id: int | None = None, hot_topic_vocab_id: int | None = None
) -> tuple[SavedVocab, bool]:
    """Save a word. Returns (saved word, created); saving it twice is not an error."""
    if jp_item_id is not None:
        item = db.session.get(JpItem, jp_item_id)
        if item is None:
            raise APIError(404, "not_found", "Study item not found.")
        fields = _copy_from_item(item)
    else:
        vocab = db.session.get(HotTopicVocab, hot_topic_vocab_id)
        if vocab is None or vocab.topic.status != TopicStatus.PUBLISHED:
            raise APIError(404, "not_found", "Word not found.")
        fields = _copy_from_topic(vocab)

    existing = _find(user, fields["word"], fields["reading"])
    if existing:
        return existing, False
    count = db.session.scalar(sa.select(sa.func.count()).where(SavedVocab.user_id == user.id))
    if count >= MAX_SAVED_WORDS:
        raise APIError(
            409, "too_many_saved_words", f"You can keep up to {MAX_SAVED_WORDS} saved words."
        )

    saved = SavedVocab(user_id=user.id, **fields)
    db.session.add(saved)
    try:
        db.session.commit()
    except IntegrityError:
        # Two clicks at the same moment: the other request saved it first.
        db.session.rollback()
        return _find(user, fields["word"], fields["reading"]), False
    return saved, True


def my_words(user: User) -> list[SavedVocab]:
    return list(
        db.session.scalars(
            sa.select(SavedVocab)
            .where(SavedVocab.user_id == user.id)
            .order_by(SavedVocab.saved_at.desc(), SavedVocab.id.desc())
        )
    )


def remove(user: User, saved_id: int) -> None:
    saved = db.session.get(SavedVocab, saved_id)
    if saved is None or saved.user_id != user.id:  # someone else's: same as missing
        raise APIError(404, "not_found", "Saved word not found.")
    db.session.delete(saved)
    db.session.commit()


def _find(user: User, word: str, reading: str) -> SavedVocab | None:
    return db.session.scalar(
        sa.select(SavedVocab).where(
            SavedVocab.user_id == user.id, SavedVocab.word == word, SavedVocab.reading == reading
        )
    )
