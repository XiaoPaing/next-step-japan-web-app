"""Japanese study content: read the data files and copy them into jp_items (step 3.1).

    backend/data/japanese/vocab.csv     words      (open dataset, see SOURCES.md)
    backend/data/japanese/kanji.csv     kanji      (open dataset)
    backend/data/japanese/grammar.json  grammar    (written by our team)
    backend/data/japanese/reading.json  reading    (written by our team)

sync() makes the table match the files: it adds new items, updates changed ones
and removes items that are no longer in the files. Nothing changed = nothing
written, so it is safe (and fast) to run on every server start.

content_json per category:
    vocab    {"word", "reading", "meaning_en"}
    kanji    {"kanji", "meanings": [...], "on": [...], "kun": [...], "strokes"}
    grammar  {"pattern", "meaning_en", "formation", "examples": [{"ja", "en"}]}
    reading  {"title_en", "text_ja", "words": [{"word", "reading", "meaning_en"}],
              "questions": [{"question_ja", "choices": [...], "answer": index}]}
"""

import csv
import json
from dataclasses import dataclass
from pathlib import Path

import sqlalchemy as sa

from app.extensions import db
from app.models import JpItem

DATA_DIR = Path(__file__).resolve().parent.parent / "data" / "japanese"
LEVELS = {1, 2, 3}  # N1-N3

# Short credit stored with every item (the full credits are on the About page).
SOURCE_VOCAB = "JLPT lists by Jonathan Waller (tanos.co.uk), CC BY"
SOURCE_KANJI = "KANJIDIC (EDRDG), CC BY-SA 4.0; JLPT levels: tanos.co.uk"
SOURCE_TEAM = "NxtStep team"


class ContentError(ValueError):
    """A data file has a mistake. The message says which file and row."""


@dataclass
class SyncResult:
    added: int = 0
    updated: int = 0
    removed: int = 0
    unchanged: int = 0

    @property
    def changed(self) -> bool:
        return bool(self.added or self.updated or self.removed)


def _split(text: str) -> list[str]:
    return [part.strip() for part in text.split(";") if part.strip()]


def _level(value, where: str) -> int:
    try:
        level = int(value)
    except (TypeError, ValueError):
        level = 0
    if level not in LEVELS:
        raise ContentError(f"{where}: level must be 1, 2 or 3, not {value!r}")
    return level


def _require(row: dict, fields: list[str], where: str) -> None:
    missing = [f for f in fields if not row.get(f)]
    if missing:
        raise ContentError(f"{where}: missing {', '.join(missing)}")


def _read_csv(path: Path):
    with open(path, encoding="utf-8", newline="") as f:
        for line, row in enumerate(csv.DictReader(f), start=2):  # line 1 = header
            yield f"{path.name} line {line}", row


def _read_json(path: Path):
    data = json.loads(path.read_text(encoding="utf-8"))
    for number, row in enumerate(data, start=1):
        yield f"{path.name} item {number}", row


def load_items(data_dir: Path | None = None) -> list[dict]:
    """All items from the files, as rows for jp_items. Raises ContentError."""
    data_dir = data_dir or DATA_DIR
    items: list[dict] = []
    order = {category: 0 for category in ("vocab", "kanji", "grammar", "reading")}

    def add(key, level, category, title, content, source):
        order[category] += 1
        items.append(
            {
                "key": key,
                "level": level,
                "category": category,
                "title": title,
                "content_json": content,
                "sort_order": order[category],
                "source": source,
            }
        )

    for where, row in _read_csv(data_dir / "vocab.csv"):
        _require(row, ["word", "meaning_en"], where)
        word, reading = row["word"].strip(), row["reading"].strip()
        content = {"word": word, "reading": reading, "meaning_en": row["meaning_en"].strip()}
        add(
            f"vocab:{word}:{reading}",
            _level(row["level"], where),
            "vocab",
            word,
            content,
            SOURCE_VOCAB,
        )

    for where, row in _read_csv(data_dir / "kanji.csv"):
        _require(row, ["kanji", "meanings"], where)
        char = row["kanji"].strip()
        content = {
            "kanji": char,
            "meanings": _split(row["meanings"]),
            "on": _split(row["on"]),
            "kun": _split(row["kun"]),
            "strokes": int(row["strokes"]) if row["strokes"] else None,
        }
        add(f"kanji:{char}", _level(row["level"], where), "kanji", char, content, SOURCE_KANJI)

    for where, row in _read_json(data_dir / "grammar.json"):
        _require(row, ["key", "pattern", "meaning_en", "examples"], where)
        content = {
            "pattern": row["pattern"],
            "meaning_en": row["meaning_en"],
            "formation": row.get("formation", ""),
            "examples": [{"ja": e["ja"], "en": e.get("en", "")} for e in row["examples"]],
        }
        add(
            f"grammar:{row['key']}",
            _level(row["level"], where),
            "grammar",
            row["pattern"],
            content,
            SOURCE_TEAM,
        )

    for where, row in _read_json(data_dir / "reading.json"):
        _require(row, ["key", "title_ja", "text_ja"], where)
        for q in row.get("questions", []):
            if not 0 <= q.get("answer", -1) < len(q.get("choices", [])):
                raise ContentError(f"{where}: an answer is not one of the choices")
        content = {
            "title_en": row.get("title_en", ""),
            "text_ja": row["text_ja"],
            "words": row.get("words", []),
            "questions": row.get("questions", []),
        }
        add(
            f"reading:{row['key']}",
            _level(row["level"], where),
            "reading",
            row["title_ja"],
            content,
            SOURCE_TEAM,
        )

    keys = [item["key"] for item in items]
    if len(keys) != len(set(keys)):
        duplicates = sorted({k for k in keys if keys.count(k) > 1})[:5]
        raise ContentError(f"The same item is listed twice: {', '.join(duplicates)}")
    return items


FIELDS = ("level", "category", "title", "content_json", "sort_order", "source")


def sync(data_dir: Path | None = None) -> SyncResult:
    """Make jp_items match the data files. Commits. Raises ContentError."""
    wanted = {item["key"]: item for item in load_items(data_dir)}
    existing = db.session.execute(
        sa.select(JpItem.id, JpItem.key, *(getattr(JpItem, f) for f in FIELDS))
    ).all()

    result = SyncResult()
    updates, remove_ids = [], []
    for row in existing:
        item = wanted.pop(row.key, None)
        if item is None:
            remove_ids.append(row.id)  # e.g. the old sample items
        elif any(getattr(row, f) != item[f] for f in FIELDS):
            updates.append({"id": row.id, **{f: item[f] for f in FIELDS}})
        else:
            result.unchanged += 1

    if remove_ids:
        # Saved words are copies, so they stay (saved_vocab.jp_item_id becomes NULL).
        db.session.execute(sa.delete(JpItem).where(JpItem.id.in_(remove_ids)))
    if updates:
        db.session.execute(sa.update(JpItem), updates)  # one UPDATE per row, by id
    if wanted:
        db.session.execute(sa.insert(JpItem), list(wanted.values()))
    db.session.commit()

    result.added, result.updated, result.removed = len(wanted), len(updates), len(remove_ids)
    return result
