"""Public hot topics (HLD M6, F5 step 4)."""

from datetime import timedelta

from app.models import HotTopic, HotTopicVocab
from app.timeutil import today_jst


def topic(db, day, position, status="published", words=()):
    t = HotTopic(
        topic_date=day,
        position=position,
        title_ja=f"トピック{position}",
        summary_ja="要約",
        source_url="https://example.com",
        status=status,
        vocab=[
            HotTopicVocab(word=w, reading="よみ", meaning_en="meaning", jlpt_level=2, sort_order=i)
            for i, w in enumerate(words)
        ],
    )
    db.session.add(t)
    db.session.commit()
    return t


def test_todays_published_topics_in_order(client, db):
    today = today_jst()
    topic(db, today, 2)
    topic(db, today, 1, words=["挑戦", "申請"])
    topic(db, today, 3, status="draft")  # not approved yet: hidden

    body = client.get("/api/v1/jp/hot-topics").get_json()

    assert [t["position"] for t in body] == [1, 2]
    assert [v["word"] for v in body[0]["vocab"]] == ["挑戦", "申請"]
    assert body[0]["vocab"][0]["jlpt_level"] == "N2"


def test_falls_back_to_the_latest_day(client, db):
    yesterday = today_jst() - timedelta(days=1)
    topic(db, yesterday, 1)
    topic(db, today_jst() + timedelta(days=1), 1)  # tomorrow: never shown early

    body = client.get("/api/v1/jp/hot-topics").get_json()

    assert [t["topic_date"] for t in body] == [yesterday.isoformat()]


def test_a_given_day_and_no_topics(client, db):
    assert client.get("/api/v1/jp/hot-topics").get_json() == []
    assert client.get("/api/v1/jp/hot-topics?date=2026-01-01").get_json() == []
    assert client.get("/api/v1/jp/hot-topics?date=not-a-date").status_code == 422
