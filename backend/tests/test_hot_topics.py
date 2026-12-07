"""Daily hot topics (HLD F5, step 3.3): news feeds, the AI, the jobs, the admin page.

No test talks to the real internet or the real AI: the feed download and the AI
call are replaced by pretend versions.
"""

import io
import json
import urllib.error
from datetime import date

import pytest
import sqlalchemy as sa

from app import ai, hot_topics
from app.ai import AIError
from app.hot_topics import Headline, draft_topics, parse_feed
from app.models import AuditLog, HotTopic, HotTopicVocab
from tests.test_admin import admin  # noqa: F401  (pytest fixture)
from tests.test_auth import bearer, login

DAY = date(2026, 12, 7)

RSS1 = """<?xml version="1.0" encoding="UTF-8"?>
<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#" xmlns="http://purl.org/rss/1.0/"
         xmlns:dc="http://purl.org/dc/elements/1.1/">
  <channel rdf:about="https://www.mext.go.jp/"><title>文部科学省</title></channel>
  <item rdf:about="https://www.mext.go.jp/a.html">
    <title>留学生の受け入れについて</title><link>https://www.mext.go.jp/a.html</link>
    <dc:date>2026-12-06T14:00:00+09:00</dc:date>
  </item>
  <item rdf:about="https://www.mext.go.jp/old.html">
    <title>古いお知らせ</title><link>https://www.mext.go.jp/old.html</link>
    <dc:date>2026-10-01T10:00:00+09:00</dc:date>
  </item>
</rdf:RDF>""".encode()

RSS2 = b"""<?xml version="1.0"?><rss version="2.0"><channel><title>x</title>
  <item><title>Scholarship news</title><link>https://example.org/s</link>
        <pubDate>Sun, 06 Dec 2026 01:00:00 GMT</pubDate></item>
</channel></rss>"""

ATOM = b"""<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom"><title>x</title>
  <entry><title>Atom news</title><link href="https://example.org/a"/>
         <updated>2026-12-05T09:00:00Z</updated></entry>
</feed>"""


# ---------- News feeds ----------


def test_parse_rss1_rss2_and_atom():
    assert parse_feed(RSS1)[0] == Headline(
        "留学生の受け入れについて", "https://www.mext.go.jp/a.html", date(2026, 12, 6)
    )
    assert parse_feed(RSS2) == [
        Headline("Scholarship news", "https://example.org/s", DAY.replace(day=6))
    ]
    assert parse_feed(ATOM) == [Headline("Atom news", "https://example.org/a", DAY.replace(day=5))]


def test_fetch_headlines_keeps_recent_news_and_skips_broken_feeds(app, monkeypatch):
    feeds = {"https://feed/1": RSS1, "https://feed/2": RSS2, "https://feed/broken": None}

    def download(url):
        if feeds[url] is None:
            raise OSError("down")
        return feeds[url]

    monkeypatch.setattr(hot_topics, "_download", download)
    monkeypatch.setitem(app.config, "HOT_TOPIC_FEEDS", list(feeds))
    with app.app_context():
        found = hot_topics.fetch_headlines(DAY)

    assert [h.title for h in found] == [
        "留学生の受け入れについて",
        "Scholarship news",
    ]  # no old news


def test_every_field_gets_a_place(app, monkeypatch):
    def feed(field, count):
        items = "".join(
            f"<item><title>{field} {n}</title><link>https://news.yahoo.co.jp/{field}/{n}</link></item>"
            for n in range(count)
        )
        return f'<rss version="2.0"><channel>{items}</channel></rss>'.encode()

    feeds = {"https://f/sports": feed("sports", 40), "https://f/world": feed("world", 2)}
    monkeypatch.setattr(hot_topics, "_download", feeds.get)
    monkeypatch.setitem(app.config, "HOT_TOPIC_FEEDS", list(feeds))
    with app.app_context():
        found = [h.title for h in hot_topics.fetch_headlines(DAY)]

    assert found[:5] == ["sports 0", "world 0", "sports 1", "world 1", "sports 2"]
    assert len(found) == hot_topics.MAX_HEADLINES


def test_credit_line_names_the_source():
    assert (
        hot_topics.source_name("https://news.yahoo.co.jp/pickup/1?source=rss") == "Yahoo!ニュース"
    )
    assert hot_topics.source_name("https://www.mext.go.jp/b_menu/a.html") == "文部科学省 (MEXT)"
    assert hot_topics.source_name("https://example.org/news") == "example.org"


# ---------- The AI ----------

HEADLINES = [
    Headline("大学の入学試験について", "https://www.mext.go.jp/1.html", DAY),
    Headline("委員会を開催します", "https://www.mext.go.jp/2.html", DAY),
    Headline("留学生の奨学金について", "https://www.mext.go.jp/3.html", DAY),
]


def topic(number, title="入試のニュース", vocab=None):
    return {
        "headline_number": number,
        "title_ja": title,
        "summary_ja": "大学の入試が変わります。留学生も確認しましょう。",
        "vocab": vocab
        or [
            {"word": "入試", "reading": "にゅうし", "meaning_en": "entrance exam", "jlpt_level": 2}
        ],
    }


@pytest.fixture
def fake_ai(app, monkeypatch):
    """Switch the AI on, with a pretend answer that tests can set."""
    answer = {"topics": [topic(1), topic(3, "奨学金のニュース")]}
    calls = []

    def generate_json(prompt, schema):
        calls.append(prompt)
        if isinstance(answer.get("error"), AIError):
            raise answer["error"]
        return answer

    monkeypatch.setattr(hot_topics, "generate_json", generate_json)
    monkeypatch.setattr(hot_topics, "ai_enabled", lambda: True)
    monkeypatch.setattr("app.api.admin_hot_topics.ai_enabled", lambda: True)
    monkeypatch.setattr(hot_topics, "fetch_headlines", lambda day=None: HEADLINES)
    answer["calls"] = calls
    return answer


def test_the_ai_gets_the_numbered_headlines(app, fake_ai):
    with app.app_context():
        draft_topics(HEADLINES)
    prompt = fake_ai["calls"][0]
    assert "1. 大学の入学試験について\n2. 委員会を開催します\n3. 留学生の奨学金について" in prompt
    assert "Never invent numbers" in prompt


def test_the_answer_is_checked_and_cleaned(app, fake_ai):
    bad_word = {"word": "", "reading": "x", "meaning_en": "x", "jlpt_level": 2}
    odd_level = {"word": "変化", "reading": "へんか", "meaning_en": "change", "jlpt_level": 9}
    fake_ai["topics"] = [
        topic(9),  # no such headline: dropped
        topic(1, vocab=[bad_word, odd_level]),
        topic(1),  # the same headline twice: dropped
        topic(3, "x" * 500),
        topic(2),
        topic(2),
    ]
    with app.app_context():
        drafts = draft_topics(HEADLINES)

    assert [d["source_url"] for d in drafts] == [
        h.url for h in (HEADLINES[0], HEADLINES[2], HEADLINES[1])
    ]
    assert drafts[0]["vocab"] == [  # the empty word is dropped, level 9 becomes "unknown"
        {"word": "変化", "reading": "へんか", "meaning_en": "change", "jlpt_level": None}
    ]
    assert len(drafts[1]["title_ja"]) == 200  # cut to fit the database


def test_no_usable_topic_is_an_error(app, fake_ai):
    fake_ai["topics"] = [topic(42)]
    with app.app_context(), pytest.raises(AIError, match="did not pick"):
        draft_topics(HEADLINES)


def gemini_on(app, monkeypatch):
    for key, value in {
        "AI_PROVIDER": "gemini",
        "GEMINI_API_KEY": "key-123",
        "GEMINI_MODEL": "m-1",
    }.items():
        monkeypatch.setitem(app.config, key, value)


def test_gemini_request_and_answer(app, monkeypatch):
    gemini_on(app, monkeypatch)
    sent = {}

    def post(url, body, headers):
        sent.update(url=url, body=body, headers=headers)
        return {"candidates": [{"content": {"parts": [{"text": '{"topics": []}'}]}}]}

    monkeypatch.setattr(ai, "_post", post)
    with app.app_context():
        assert ai.generate_json("Hello", {"type": "object"}) == {"topics": []}

    assert (
        sent["url"] == "https://generativelanguage.googleapis.com/v1beta/models/m-1:generateContent"
    )
    assert sent["headers"] == {"x-goog-api-key": "key-123"}
    assert sent["body"]["contents"] == [{"role": "user", "parts": [{"text": "Hello"}]}]
    assert sent["body"]["generationConfig"]["responseMimeType"] == "application/json"
    assert sent["body"]["generationConfig"]["responseJsonSchema"] == {"type": "object"}
    assert sent["body"]["generationConfig"]["thinkingConfig"] == {"thinkingLevel": "low"}


@pytest.mark.parametrize(
    ("status", "message"),
    [(429, "free AI limit"), (403, "key was refused"), (500, "error 500")],
)
def test_gemini_errors_become_readable_messages(app, monkeypatch, status, message):
    gemini_on(app, monkeypatch)

    def fail(request, timeout, context):
        raise urllib.error.HTTPError(request.full_url, status, "x", {}, io.BytesIO(b"{}"))

    monkeypatch.setattr("urllib.request.urlopen", fail)
    with app.app_context(), pytest.raises(AIError, match=message):
        ai.generate_json("Hello", {})


def test_google_reason_is_shown_without_the_key(app, monkeypatch, caplog):
    gemini_on(app, monkeypatch)
    body = b'{"error": {"code": 400, "status": "INVALID_ARGUMENT", "message": "Bad key key-123."}}'

    def fail(request, timeout, context):
        raise urllib.error.HTTPError(request.full_url, 400, "Bad Request", {}, io.BytesIO(body))

    monkeypatch.setattr("urllib.request.urlopen", fail)
    with app.app_context(), pytest.raises(AIError) as raised:
        ai.generate_json("Hello", {})

    assert (
        str(raised.value)
        == "The AI service answered with error 400: INVALID_ARGUMENT Bad key [key hidden]."
    )
    assert "INVALID_ARGUMENT" in caplog.text and "key-123" not in caplog.text


def test_a_strange_answer_is_an_error(app, monkeypatch):
    gemini_on(app, monkeypatch)
    monkeypatch.setattr(ai, "_post", lambda *a: {"candidates": []})
    with app.app_context(), pytest.raises(AIError, match="expected format"):
        ai.generate_json("Hello", {})


def test_ai_is_off_by_default(app):
    with app.app_context():
        assert not ai.ai_enabled()
        result = hot_topics.generate(DAY)
    assert result.ok and result.created == 0 and "by hand" in result.message


# ---------- The jobs ----------


def test_generate_saves_drafts_once(db, fake_ai):
    first = hot_topics.generate(DAY)
    assert (first.ok, first.created) == (True, 2)
    topics = hot_topics.topics_on(DAY)
    assert [(t.position, t.status, t.source_url) for t in topics] == [
        (1, "draft", "https://www.mext.go.jp/1.html"),
        (2, "draft", "https://www.mext.go.jp/3.html"),
    ]
    assert topics[0].vocab[0].word == "入試"

    again = hot_topics.generate(DAY)
    assert (again.ok, again.created) == (True, 0)  # topics exist: nothing new
    assert len(fake_ai["calls"]) == 1


def test_generate_reports_problems_and_saves_nothing(db, fake_ai):
    fake_ai["error"] = AIError("The free AI limit is used up for now. Try again later.")
    result = hot_topics.generate(DAY)
    assert (result.ok, result.message) == (
        False,
        "The free AI limit is used up for now. Try again later.",
    )
    assert hot_topics.topics_on(DAY) == []


def test_publish_drafts_at_seven(db, fake_ai):
    hot_topics.generate(DAY)
    other_day = HotTopic(topic_date=date(2026, 12, 8), position=1, title_ja="明日",
                         summary_ja="s", source_url="https://x.org")  # fmt: skip
    db.session.add(other_day)
    db.session.commit()

    assert hot_topics.publish_drafts(DAY).published == 2
    assert {t.status for t in hot_topics.topics_on(DAY)} == {"published"}
    assert other_day.status == "draft"  # only that day


def test_job_addresses_need_the_secret(client, app, db, fake_ai, monkeypatch):
    url = f"/internal/jobs/hot-topics?date={DAY}"
    assert client.post(url).status_code == 404  # no JOB_SECRET set: switched off
    monkeypatch.setitem(app.config, "JOB_SECRET", "s" * 40)
    assert client.post(url, headers={"X-Job-Secret": "wrong"}).status_code == 404

    made = client.post(url, headers={"X-Job-Secret": "s" * 40}).get_json()
    assert made == {
        "ok": True,
        "created": 2,
        "published": 0,
        "message": f"2 draft topics for {DAY}.",
    }
    published = client.post(
        f"/internal/jobs/publish-hot-topics?date={DAY}", headers={"X-Job-Secret": "s" * 40}
    ).get_json()
    assert published["published"] == 2

    [shown, _] = client.get(f"/api/v1/jp/hot-topics?date={DAY}").get_json()
    assert shown["source_name"] == "文部科学省 (MEXT)"


# ---------- AI_PROVIDER=github: GitHub Actions calls Gemini ----------

SECRET = {"X-Job-Secret": "s" * 40}


@pytest.fixture
def github_mode(app, monkeypatch):
    monkeypatch.setitem(app.config, "AI_PROVIDER", "github")
    monkeypatch.setitem(app.config, "JOB_SECRET", "s" * 40)
    monkeypatch.setattr(hot_topics, "fetch_headlines", lambda day=None: HEADLINES)


def gemini_response(answer):
    return {
        "candidates": [{"content": {"parts": [{"text": json.dumps(answer, ensure_ascii=False)}]}}]
    }


def test_github_gets_the_request_then_the_server_checks_and_saves(client, db, github_mode):
    prep = client.post(f"/internal/jobs/hot-topics/prepare?date={DAY}", headers=SECRET).get_json()
    assert (prep["ok"], prep["action"], prep["model"]) == (True, "ask_ai", "gemini-3.5-flash")
    assert prep["request"]["generationConfig"]["responseJsonSchema"] == hot_topics.SCHEMA
    assert "1. 大学の入学試験について" in prep["request"]["contents"][0]["parts"][0]["text"]
    assert len(prep["headlines"]) == 3

    answer = {"topics": [topic(1), topic(9)]}  # 9 does not exist: dropped
    body = {"date": prep["date"], "headlines": prep["headlines"], "gemini": gemini_response(answer)}
    saved = client.post("/internal/jobs/hot-topics/answer", json=body, headers=SECRET).get_json()

    assert saved == {
        "ok": True,
        "created": 1,
        "published": 0,
        "message": f"1 draft topics for {DAY}.",
    }
    assert hot_topics.topics_on(DAY)[0].source_url == "https://www.mext.go.jp/1.html"
    again = client.post(f"/internal/jobs/hot-topics/prepare?date={DAY}", headers=SECRET).get_json()
    assert again["action"] == "done"  # topics exist now


def test_answers_with_links_to_other_sites_are_refused(client, db, github_mode):
    body = {
        "date": DAY.isoformat(),
        "headlines": [{"title": "罠", "url": "https://evil.example.com/x", "published": None}],
        "gemini": gemini_response({"topics": [topic(1)]}),
    }
    result = client.post("/internal/jobs/hot-topics/answer", json=body, headers=SECRET).get_json()
    assert result["ok"] is False and "Not one of our news sources" in result["message"]
    assert hot_topics.topics_on(DAY) == []


def test_answer_needs_the_secret_and_github_mode(client, app, db, github_mode):
    body = {
        "date": DAY.isoformat(),
        "headlines": [{"title": "x", "url": HEADLINES[0].url}],
        "gemini": {},
    }
    assert client.post("/internal/jobs/hot-topics/answer", json=body).status_code == 404
    bad = client.post("/internal/jobs/hot-topics/answer", json=body, headers=SECRET).get_json()
    assert bad["ok"] is False and "expected format" in bad["message"]

    app.config["AI_PROVIDER"] = "none"
    off = client.post("/internal/jobs/hot-topics/answer", json=body, headers=SECRET).get_json()
    assert off["ok"] is False and "not github" in off["message"]
    prep = client.post("/internal/jobs/hot-topics/prepare", headers=SECRET).get_json()
    assert (prep["ok"], prep["action"]) == (True, "done")  # AI off: nothing to do, green


def test_admin_page_links_to_github_in_github_mode(client, db, admin, github_mode):  # noqa: F811
    day = client.get(f"{A}?date={DAY}", headers=admin).get_json()
    assert (day["ai_enabled"], day["ai_provider"]) == (False, "github")
    assert day["workflow_url"].endswith("/actions/workflows/hot-topics.yml")


# ---------- Admin page ----------

A = "/api/v1/admin/hot-topics"
NEW = {
    "topic_date": DAY.isoformat(),
    "title_ja": "大学の説明会",
    "summary_ja": "説明会があります。",
    "source_url": "https://www.mext.go.jp/x.html",
    "vocab": [
        {
            "word": "説明会",
            "reading": "せつめいかい",
            "meaning_en": "info session",
            "jlpt_level": "N2",
        }
    ],
}


def test_only_admins(client, db, make_user):
    assert client.get(A).status_code == 401
    make_user(email="s@example.com")
    student = bearer(login(client, email="s@example.com").get_json()["access_token"])
    assert client.get(A, headers=student).status_code == 403
    assert client.post(A, json=NEW, headers=student).status_code == 403


def test_write_edit_publish_and_delete_by_hand(client, db, admin):  # noqa: F811
    day = client.get(f"{A}?date={DAY}", headers=admin).get_json()
    assert day == {
        "date": DAY.isoformat(),
        "ai_enabled": False,
        "ai_provider": "none",
        "workflow_url": None,
        "topics": [],
    }

    made = client.post(A, json=NEW, headers=admin)
    assert made.status_code == 201
    topic = made.get_json()
    assert (topic["position"], topic["status"], topic["vocab"][0]["jlpt_level"]) == (
        1,
        "draft",
        "N2",
    )
    assert client.get(f"/api/v1/jp/hot-topics?date={DAY}").get_json() == []  # drafts are hidden

    edited = client.patch(
        f"{A}/{topic['id']}",
        json={"title_ja": "大学の説明会（オンライン）", "vocab": [{"word": "参加"}]},
        headers=admin,
    ).get_json()
    assert edited["title_ja"] == "大学の説明会（オンライン）"
    assert [w["word"] for w in edited["vocab"]] == ["参加"]  # words replaced
    assert db.session.scalar(sa.select(sa.func.count()).select_from(HotTopicVocab)) == 1

    client.post(f"{A}/{topic['id']}/publish", headers=admin)
    [public] = client.get(f"/api/v1/jp/hot-topics?date={DAY}").get_json()
    assert public["title_ja"] == "大学の説明会（オンライン）"

    client.post(f"{A}/{topic['id']}/unpublish", headers=admin)
    assert client.get(f"/api/v1/jp/hot-topics?date={DAY}").get_json() == []

    assert client.delete(f"{A}/{topic['id']}", headers=admin).status_code == 204
    actions = db.session.scalars(sa.select(AuditLog.action).order_by(AuditLog.id)).all()
    assert actions == ["create", "update", "publish", "unpublish", "delete"]


def test_at_most_three_topics_a_day(client, db, admin):  # noqa: F811
    for _ in range(3):
        assert client.post(A, json=NEW, headers=admin).status_code == 201
    full = client.post(A, json=NEW, headers=admin)
    assert (full.status_code, full.get_json()["error"]["code"]) == (409, "topics_full")
    positions = [
        t["position"] for t in client.get(f"{A}?date={DAY}", headers=admin).get_json()["topics"]
    ]
    assert positions == [1, 2, 3]


def test_bad_input_is_refused(client, db, admin):  # noqa: F811
    for change in (
        {"source_url": "javascript:alert(1)"},
        {"title_ja": ""},
        {"vocab": [{"word": ""}]},
    ):
        assert client.post(A, json={**NEW, **change}, headers=admin).status_code == 422


def test_admin_lets_the_ai_draft_now(client, db, admin, fake_ai):  # noqa: F811
    assert client.get(f"{A}?date={DAY}", headers=admin).get_json()["ai_enabled"] is True

    result = client.post(f"{A}/generate", json={"date": DAY.isoformat()}, headers=admin).get_json()

    assert result == {"ok": True, "created": 2, "message": f"2 draft topics for {DAY}."}
    assert len(client.get(f"{A}?date={DAY}", headers=admin).get_json()["topics"]) == 2
    assert client.get("/api/v1/admin/summary", headers=admin).get_json()["draft_hot_topics"] >= 0


def test_production_needs_a_key_for_gemini(monkeypatch):
    from app.config import ProductionConfig
    from tests.test_deploy import production

    production(monkeypatch, AI_PROVIDER="gemini", GEMINI_API_KEY="")
    with pytest.raises(RuntimeError, match="GEMINI_API_KEY"):
        ProductionConfig.check()
    production(monkeypatch, AI_PROVIDER="github", GEMINI_API_KEY="")
    ProductionConfig.check()  # the key is a GitHub secret, not on Render
    production(monkeypatch, AI_PROVIDER="claude")
    with pytest.raises(RuntimeError, match="AI_PROVIDER"):
        ProductionConfig.check()


def test_saved_json_is_valid_for_the_schema():
    # The answer format we send to Gemini must itself be valid JSON.
    assert json.loads(json.dumps(hot_topics.SCHEMA))["required"] == ["topics"]
