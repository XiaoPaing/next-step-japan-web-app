"""Saved words (HLD M6, step 3.2): save from study items and hot topics, list, remove."""

from datetime import date

import pytest

from app.models import HotTopic, HotTopicVocab, JpItem, SavedVocab
from tests.test_auth import bearer, login

S = "/api/v1/me/saved-words"


@pytest.fixture
def student(client, make_user):
    make_user(email="student@example.com")
    return bearer(login(client, email="student@example.com").get_json()["access_token"])


@pytest.fixture
def items(db):
    """One item of each category, and a published and a draft hot topic."""
    made = {
        "vocab": JpItem(key="vocab:申請:しんせい", level=2, category="vocab", title="申請",
                        content_json={"word": "申請", "reading": "しんせい",
                                      "meaning_en": "application"}),
        "kanji": JpItem(key="kanji:募", level=2, category="kanji", title="募",
                        content_json={"kanji": "募", "meanings": ["recruit", "gather"],
                                      "on": ["ぼ"], "kun": ["つの(る)"], "strokes": 12}),
        "grammar": JpItem(key="grammar:x", level=2, category="grammar", title="〜に応じて",
                          content_json={"pattern": "〜に応じて", "meaning_en": "depending on"}),
    }  # fmt: skip
    published = HotTopic(topic_date=date(2026, 12, 6), position=1, title_ja="ニュース",
                         summary_ja="要約", source_url="https://example.com", status="published",
                         vocab=[HotTopicVocab(word="締め切り", reading="しめきり",
                                              meaning_en="deadline", jlpt_level=2)])  # fmt: skip
    draft = HotTopic(topic_date=date(2026, 12, 6), position=2, title_ja="下書き",
                     summary_ja="要約", source_url="https://example.com", status="draft",
                     vocab=[HotTopicVocab(word="秘密", reading="ひみつ",
                                          meaning_en="secret")])  # fmt: skip
    db.session.add_all([*made.values(), published, draft])
    db.session.commit()
    made["topic_word"] = published.vocab[0]
    made["draft_word"] = draft.vocab[0]
    return made


def save(client, headers, **body):
    return client.post(S, json=body, headers=headers)


def test_guests_cannot_save(client, db):
    assert client.get(S).status_code == 401
    assert client.post(S, json={"jp_item_id": 1}).status_code == 401


def test_save_list_and_remove(client, student, items):
    first = save(client, student, jp_item_id=items["vocab"].id)
    assert first.status_code == 201
    assert save(client, student, jp_item_id=items["vocab"].id).status_code == 200  # again: fine
    assert save(client, student, jp_item_id=items["kanji"].id).status_code == 201
    assert save(client, student, hot_topic_vocab_id=items["topic_word"].id).status_code == 201

    words = client.get(S, headers=student).get_json()
    assert [w["word"] for w in words] == ["締め切り", "募", "申請"]  # newest first
    topic_word, kanji, vocab = words
    assert vocab | {"id": 0, "saved_at": ""} == {
        "id": 0,
        "word": "申請",
        "reading": "しんせい",
        "meaning_en": "application",
        "jlpt_level": "N2",
        "source": "study",
        "from_topic_title": None,
        "from_date": None,
        "jp_item_id": items["vocab"].id,
        "saved_at": "",
    }
    assert (kanji["reading"], kanji["meaning_en"]) == ("ぼ、つの(る)", "recruit; gather")
    assert topic_word["source"] == "hot_topic"
    assert (topic_word["from_topic_title"], topic_word["from_date"]) == ("ニュース", "2026-12-06")

    assert client.delete(f"{S}/{first.get_json()['id']}", headers=student).status_code == 204
    assert [w["word"] for w in client.get(S, headers=student).get_json()] == ["締め切り", "募"]


def test_a_saved_word_stays_when_the_study_data_changes(client, db, student, items):
    save(client, student, jp_item_id=items["vocab"].id)
    db.session.delete(items["vocab"])  # e.g. removed by `flask jp-import`
    db.session.commit()

    [word] = client.get(S, headers=student).get_json()
    assert (word["word"], word["jp_item_id"]) == ("申請", None)  # it's a copy


def test_what_cannot_be_saved(client, student, items):
    grammar = save(client, student, jp_item_id=items["grammar"].id)
    assert (grammar.status_code, grammar.get_json()["error"]["code"]) == (422, "not_saveable")
    assert save(client, student, jp_item_id=99999).status_code == 404
    assert save(client, student, hot_topic_vocab_id=items["draft_word"].id).status_code == 404
    # Exactly one of the two ids
    assert save(client, student).status_code == 422
    both = {"jp_item_id": items["vocab"].id, "hot_topic_vocab_id": items["topic_word"].id}
    assert save(client, student, **both).status_code == 422
    # Text sent by the browser is not accepted: the server copies it itself.
    assert save(client, student, word="偽物", reading="にせもの").status_code == 422


def test_only_my_own_words(client, db, make_user, student, items):
    make_user(email="other@example.com")
    other = bearer(login(client, email="other@example.com").get_json()["access_token"])
    mine = save(client, student, jp_item_id=items["vocab"].id).get_json()

    assert client.get(S, headers=other).get_json() == []
    assert client.delete(f"{S}/{mine['id']}", headers=other).status_code == 404
    assert db.session.get(SavedVocab, mine["id"]) is not None


def test_limit_per_user(client, student, items, monkeypatch):
    monkeypatch.setattr("app.saved_words.MAX_SAVED_WORDS", 1)
    save(client, student, jp_item_id=items["vocab"].id)

    res = save(client, student, jp_item_id=items["kanji"].id)
    assert (res.status_code, res.get_json()["error"]["code"]) == (409, "too_many_saved_words")


def test_hot_topic_words_have_an_id_for_saving(client, items):
    [topic] = client.get("/api/v1/jp/hot-topics?date=2026-12-06").get_json()
    assert topic["vocab"][0]["id"] == items["topic_word"].id
