"""Japanese study content (step 3.1): the data files, `flask jp-import`, the API.

Most tests use a few tiny data files (written into a temporary folder), because
loading all 8,600 real items into the test database for every test is slow.
One test checks that the real files in backend/data/japanese are valid.
"""

import csv
import json

import pytest
import sqlalchemy as sa

from app import jp_content
from app.jp_content import ContentError, load_items, sync
from app.models import JpItem

# ---------- The real files ----------


def test_the_real_data_files_are_valid():
    items = load_items()  # raises ContentError on any mistake

    by_category = {}
    for item in items:
        by_category.setdefault(item["category"], []).append(item)
        assert item["level"] in (1, 2, 3)
    assert len(by_category["vocab"]) > 6000
    assert len(by_category["kanji"]) > 1900
    assert len(by_category["grammar"]) >= 45
    assert len(by_category["reading"]) >= 6
    # Every level has every category (the Japanese page shows tabs for all of them).
    for level in (1, 2, 3):
        assert {i["category"] for i in items if i["level"] == level} == set(by_category)
    # Every item says where it comes from (the licenses ask for credit).
    assert all(item["source"] for item in items)


# ---------- Tiny test files ----------


def write_files(folder, vocab=None, kanji=None, grammar=None, reading=None):
    vocab = vocab or [
        {"level": 3, "word": "準備", "reading": "じゅんび", "meaning_en": "preparation"},
        {"level": 2, "word": "申請", "reading": "しんせい", "meaning_en": "application"},
        {"level": 2, "word": "締め切り", "reading": "しめきり", "meaning_en": "deadline"},
    ]
    kanji = kanji or [
        {"level": 2, "kanji": "募", "meanings": "recruit; gather", "on": "ぼ",
         "kun": "つの(る)", "strokes": 12},
    ]  # fmt: skip
    grammar = grammar or [
        {"key": "n2-niojite", "level": 2, "pattern": "〜に応じて",
         "meaning_en": "depending on", "formation": "N + に応じて",
         "examples": [{"ja": "成績に応じて決まる。", "en": "It depends on grades."}]},
    ]  # fmt: skip
    reading = reading or [
        {"key": "n3-day", "level": 3, "title_ja": "留学生の一日", "title_en": "A day",
         "text_ja": "毎朝七時に起きます。", "words": [],
         "questions": [{"question_ja": "何時に起きますか。", "choices": ["六時", "七時"],
                        "answer": 1}]},
    ]  # fmt: skip
    for name, rows in (("vocab.csv", vocab), ("kanji.csv", kanji)):
        with open(folder / name, "w", encoding="utf-8", newline="") as f:
            writer = csv.DictWriter(f, fieldnames=list(rows[0]))
            writer.writeheader()
            writer.writerows(rows)
    (folder / "grammar.json").write_text(json.dumps(grammar, ensure_ascii=False), "utf-8")
    (folder / "reading.json").write_text(json.dumps(reading, ensure_ascii=False), "utf-8")
    return folder


def test_items_from_the_files(tmp_path):
    items = {i["key"]: i for i in load_items(write_files(tmp_path))}

    assert set(items) == {
        "vocab:準備:じゅんび",
        "vocab:申請:しんせい",
        "vocab:締め切り:しめきり",
        "kanji:募",
        "grammar:n2-niojite",
        "reading:n3-day",
    }
    assert items["kanji:募"]["content_json"] == {
        "kanji": "募",
        "meanings": ["recruit", "gather"],
        "on": ["ぼ"],
        "kun": ["つの(る)"],
        "strokes": 12,
    }
    assert items["vocab:申請:しんせい"]["level"] == 2
    assert items["reading:n3-day"]["title"] == "留学生の一日"


@pytest.mark.parametrize(
    ("change", "message"),
    [
        ({"vocab": [{"level": 4, "word": "本", "reading": "ほん", "meaning_en": "book"}]},
         "level must be 1, 2 or 3"),
        ({"vocab": [{"level": 3, "word": "本", "reading": "ほん", "meaning_en": ""}]},
         "vocab.csv line 2: missing meaning_en"),
        ({"vocab": [{"level": 3, "word": "本", "reading": "ほん", "meaning_en": "book"}] * 2},
         "listed twice"),
        ({"reading": [{"key": "x", "level": 3, "title_ja": "t", "text_ja": "t",
                       "questions": [{"question_ja": "?", "choices": ["a"], "answer": 3}]}]},
         "answer is not one of the choices"),
    ],
)  # fmt: skip
def test_mistakes_in_the_files_are_reported(tmp_path, change, message):
    with pytest.raises(ContentError, match=message):
        load_items(write_files(tmp_path, **change))


# ---------- flask jp-import (sync) ----------


def stored(db):
    return {item.key: item for item in db.session.scalars(sa.select(JpItem))}


def test_import_adds_then_changes_nothing(db, tmp_path):
    folder = write_files(tmp_path)

    first = sync(folder)
    assert (first.added, first.updated, first.removed) == (6, 0, 0)

    second = sync(folder)
    assert not second.changed
    assert second.unchanged == 6


def test_import_updates_and_removes(db, tmp_path):
    db.session.add(  # an old sample item, not in the files
        JpItem(key="sample:1", level=2, category="vocab", title="挑戦", content_json={})
    )
    db.session.commit()
    sync(write_files(tmp_path))
    old_id = stored(db)["vocab:申請:しんせい"].id

    vocab = [
        {"level": 3, "word": "準備", "reading": "じゅんび", "meaning_en": "preparation"},
        {"level": 2, "word": "申請", "reading": "しんせい", "meaning_en": "application (official)"},
    ]  # 締め切り removed, 申請 changed
    result = sync(write_files(tmp_path, vocab=vocab))

    assert (result.added, result.updated, result.removed) == (0, 1, 1)
    items = stored(db)
    assert "vocab:締め切り:しめきり" not in items and "sample:1" not in items
    assert items["vocab:申請:しんせい"].id == old_id  # same row, so saved words keep their link
    assert items["vocab:申請:しんせい"].content_json["meaning_en"] == "application (official)"


def test_the_cli_command(app, db, tmp_path, monkeypatch):
    monkeypatch.setattr(jp_content, "DATA_DIR", write_files(tmp_path))

    output = app.test_cli_runner().invoke(args=["jp-import"]).output

    assert "6 added, 0 updated, 0 removed, 0 unchanged" in output


# ---------- API ----------


@pytest.fixture
def items(db, tmp_path):
    sync(write_files(tmp_path))


def titles(client, query=""):
    res = client.get(f"/api/v1/jp/items{query}")
    assert res.status_code == 200, res.get_json()
    return [item["title"] for item in res.get_json()["items"]]


def test_list_items_by_level_and_category(client, items):
    assert titles(client, "?level=N2&category=vocab") == ["申請", "締め切り"]
    assert titles(client, "?level=N3") == ["留学生の一日", "準備"]  # category order: reading, vocab
    assert len(titles(client)) == 6

    res = client.get("/api/v1/jp/items?level=N2&category=kanji").get_json()
    assert res["total"] == 1
    assert res["items"][0] == {
        "id": res["items"][0]["id"],
        "level": "N2",
        "category": "kanji",
        "title": "募",
        "content": {
            "kanji": "募",
            "meanings": ["recruit", "gather"],
            "on": ["ぼ"],
            "kun": ["つの(る)"],
            "strokes": 12,
        },
        "source": jp_content.SOURCE_KANJI,
    }


def test_search_word_reading_or_meaning(client, items):
    assert titles(client, "?q=しめきり") == ["締め切り"]
    assert titles(client, "?q=Deadline") == ["締め切り"]
    assert titles(client, "?q=gather") == ["募"]
    assert titles(client, "?q=word") == []  # the names inside the data are not searched
    assert titles(client, "?q=100%25") == []  # % is a normal character here


def test_wrong_filters_are_refused(client, items):
    assert client.get("/api/v1/jp/items?category=songs").status_code == 422
    assert client.get("/api/v1/jp/items?level=N7").status_code == 422


def test_paging(client, items):
    res = client.get("/api/v1/jp/items?per_page=2&page=2").get_json()
    assert (res["total"], res["page"], len(res["items"])) == (6, 2, 2)


def test_summary(client, items):
    res = client.get("/api/v1/jp/summary")

    assert res.get_json() == [
        {"level": "N3", "counts": {"vocab": 1, "kanji": 0, "grammar": 0, "reading": 1}},
        {"level": "N2", "counts": {"vocab": 2, "kanji": 1, "grammar": 1, "reading": 0}},
        {"level": "N1", "counts": {"vocab": 0, "kanji": 0, "grammar": 0, "reading": 0}},
    ]
