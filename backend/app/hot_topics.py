"""Daily hot topics (HLD flow F5, step 3.3).

    05:00 JST  generate()        read the news feeds, the AI drafts 3 topics -> saved as DRAFT
    morning    an admin checks them on Admin -> Hot topics, edits, publishes
    07:00 JST  publish_drafts()  whatever is still a draft is published (fallback)

AI_PROVIDER decides who drafts the topics:
    none    nobody: admins write them by hand on the same admin page
    gemini  this server calls Gemini (works on a PC in Japan)
    github  GitHub Actions calls Gemini, because Google refuses free calls from our
            Render server's location. The server still does everything else:
            prepare() gives GitHub the headlines and the exact request, and
            save_answer() checks Gemini's answer and saves the drafts.

Copyright (HLD §12): we never copy articles. We read only HEADLINES and links, the
AI writes its own short summary in easy Japanese, and every topic credits and
links to its source. Default source: Yahoo!ニュース topic feeds (7 fields). Note:
Yahoo's RSS terms say "personal use only"; the team chose to use it for this
educational project and shows the credit. MEXT (Government Standard Terms, CC BY
4.0 compatible) is a fully allowed alternative: set HOT_TOPIC_FEEDS.
"""

import ssl
import urllib.request
import xml.etree.ElementTree as ET
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from email.utils import parsedate_to_datetime
from urllib.parse import urlparse

import certifi
import sqlalchemy as sa
from flask import current_app

from app.ai import AIError, ai_enabled, gemini_request, generate_json, read_answer
from app.extensions import db
from app.models import HotTopic, HotTopicVocab
from app.models.enums import TopicStatus
from app.timeutil import JST, now_utc, today_jst

MAX_HEADLINES = 30  # sent to the AI
RECENT_DAYS = 7  # older news is not "hot"
MAX_FEED_BYTES = 2 * 1024 * 1024
USER_AGENT = "NxtStep/1.0 (student project; daily study topics)"

# Credit shown with each topic, by the source's web address.
SOURCE_NAMES = {
    "news.yahoo.co.jp": "Yahoo!ニュース",
    "www.mext.go.jp": "文部科学省 (MEXT)",
}


def source_name(url: str) -> str:
    host = urlparse(url).hostname or ""
    return SOURCE_NAMES.get(host, host)


# ---------- Reading the news feeds ----------


@dataclass
class Headline:
    title: str
    url: str
    published: date | None


def _local(tag: str) -> str:
    """'{http://purl.org/rss/1.0/}item' -> 'item'"""
    return tag.rsplit("}", 1)[-1]


def _date(text: str | None) -> date | None:
    if not text:
        return None
    text = text.strip()
    try:
        value = datetime.fromisoformat(text.replace("Z", "+00:00"))  # 2026-12-04T19:31:00+09:00
    except ValueError:
        try:
            value = parsedate_to_datetime(text)  # Fri, 04 Dec 2026 10:31:00 GMT
        except (TypeError, ValueError):
            return None
    if value.tzinfo is None:
        value = value.replace(tzinfo=JST)
    return value.astimezone(JST).date()


def parse_feed(data: bytes) -> list[Headline]:
    """Headlines from an RSS 1.0 (RDF), RSS 2.0 or Atom feed."""
    root = ET.fromstring(data)
    headlines = []
    for element in root.iter():
        if _local(element.tag) not in ("item", "entry"):
            continue
        fields: dict[str, str] = {}
        for child in element:
            name = _local(child.tag)
            if name == "link" and child.get("href"):  # Atom
                fields.setdefault("link", child.get("href", ""))
            elif child.text and name in (
                "title",
                "link",
                "date",
                "pubDate",
                "updated",
                "published",
            ):
                fields.setdefault(name, child.text.strip())
        link = fields.get("link") or element.get(
            "{http://www.w3.org/1999/02/22-rdf-syntax-ns#}about", ""
        )
        title = " ".join(fields.get("title", "").split())
        if title and link.startswith(("https://", "http://")):
            when = fields.get("date") or fields.get("pubDate") or fields.get("updated")
            headlines.append(Headline(title, link, _date(when or fields.get("published"))))
    return headlines


# certifi's certificate list, so https works the same on every PC and on Render
# (Windows sometimes lacks newer root certificates, e.g. the one www.mext.go.jp uses).
TLS = ssl.create_default_context(cafile=certifi.where())


def _download(url: str) -> bytes:
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(request, timeout=20, context=TLS) as response:
        return response.read(MAX_FEED_BYTES)


def fetch_headlines(today: date | None = None) -> list[Headline]:
    """Recent headlines, taking turns between the feeds (fields) so every field gets
    a place in the list, newest first within each feed. A broken feed is skipped."""
    today = today or today_jst()
    per_feed: list[list[Headline]] = []
    for feed in current_app.config["HOT_TOPIC_FEEDS"]:
        try:
            items = parse_feed(_download(feed))
        except Exception as error:  # noqa: BLE001  (one bad feed must not stop the others)
            current_app.logger.warning("Hot topics: could not read %s: %s", feed, error)
            continue
        recent = [
            item
            for item in items
            if not item.published or today - timedelta(days=RECENT_DAYS) <= item.published <= today
        ]
        per_feed.append(sorted(recent, key=lambda h: h.published or date.min, reverse=True))

    found: dict[str, Headline] = {}  # by link: the same news in two feeds counts once
    for turn in range(max(map(len, per_feed), default=0)):
        for items in per_feed:
            if turn < len(items):
                found.setdefault(items[turn].url, items[turn])
    return list(found.values())[:MAX_HEADLINES]


# ---------- Asking the AI ----------

# The prompt and the answer format stay fixed (HLD §12: "keep prompt and output format fixed").
PROMPT = """\
You help international students in Japan who study Japanese (JLPT N3 to N1).
Below are today's Japanese news headlines from different fields (society, world,
economy, entertainment, sports, technology, science), numbered.

Pick 3 headlines (or fewer, if fewer are suitable) from 3 DIFFERENT fields that are
interesting for international students living or studying in Japan and good for
learning everyday Japanese. Skip violent crime, deaths and other upsetting news,
and skip headlines that are only a person's name or too short to understand.

For each picked headline write:
- title_ja: a short, clear title in easy Japanese (at most 40 characters).
- summary_ja: 2 or 3 short sentences in easy Japanese (JLPT N3 level) that explain
  what the headline is about and why it is interesting. Use ONLY facts that
  are in the headline, plus general well-known background. Never invent numbers,
  dates, names or details that are not in the headline. Do not copy the headline.
- vocab: 5 to 8 useful words from your title and summary, each with word (as
  written in Japanese), reading (hiragana), meaning_en (short English meaning) and
  jlpt_level (1 to 5, the JLPT level where the word is usually taught).
- headline_number: the number of the headline you used.

Headlines:
{headlines}
"""

SCHEMA = {
    "type": "object",
    "properties": {
        "topics": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "headline_number": {"type": "integer"},
                    "title_ja": {"type": "string"},
                    "summary_ja": {"type": "string"},
                    "vocab": {
                        "type": "array",
                        "items": {
                            "type": "object",
                            "properties": {
                                "word": {"type": "string"},
                                "reading": {"type": "string"},
                                "meaning_en": {"type": "string"},
                                "jlpt_level": {"type": "integer"},
                            },
                            "required": ["word", "reading", "meaning_en", "jlpt_level"],
                        },
                    },
                },
                "required": ["headline_number", "title_ja", "summary_ja", "vocab"],
            },
        }
    },
    "required": ["topics"],
}


def _text(value, length: int) -> str:
    text = " ".join(str(value or "").split())
    return text[:length]


def build_prompt(headlines: list[Headline]) -> str:
    numbered = "\n".join(f"{n}. {h.title}" for n, h in enumerate(headlines, start=1))
    return PROMPT.format(headlines=numbered)


def draft_topics(headlines: list[Headline]) -> list[dict]:
    """Ask the AI for up to 3 topics; check and clean its answer. Raises AIError."""
    return clean_answer(generate_json(build_prompt(headlines), SCHEMA), headlines)


def clean_answer(answer: dict, headlines: list[Headline]) -> list[dict]:
    """Keep only valid topics about OUR headlines, cut to fit. Raises AIError."""
    topics, used = [], set()
    for topic in answer.get("topics", []) if isinstance(answer, dict) else []:
        if not isinstance(topic, dict):
            continue
        number = topic.get("headline_number")
        # The link always comes from OUR list, so the AI can never invent a source.
        if not isinstance(number, int) or not 1 <= number <= len(headlines) or number in used:
            continue
        title, summary = _text(topic.get("title_ja"), 200), _text(topic.get("summary_ja"), 1000)
        if not title or not summary:
            continue
        vocab = []
        for word in topic.get("vocab") or []:
            if not isinstance(word, dict) or not _text(word.get("word"), 100):
                continue
            level = word.get("jlpt_level")
            vocab.append(
                {
                    "word": _text(word["word"], 100),
                    "reading": _text(word.get("reading"), 100) or None,
                    "meaning_en": _text(word.get("meaning_en"), 200) or None,
                    "jlpt_level": level if isinstance(level, int) and 1 <= level <= 5 else None,
                }
            )
        used.add(number)
        topics.append(
            {
                "title_ja": title,
                "summary_ja": summary,
                "source_url": headlines[number - 1].url,
                "vocab": vocab[:10],
            }
        )
        if len(topics) == 3:
            break
    if not topics:
        raise AIError("The AI did not pick any usable topic.")
    return topics


# ---------- The two daily jobs ----------


@dataclass
class JobResult:
    ok: bool
    created: int = 0
    published: int = 0
    message: str = ""


def topics_on(day: date) -> list[HotTopic]:
    return list(
        db.session.scalars(
            sa.select(HotTopic).where(HotTopic.topic_date == day).order_by(HotTopic.position)
        )
    )


def generate(day: date | None = None) -> JobResult:
    """05:00 job: draft the day's topics with AI. Safe to run again (skips if any exist)."""
    day = day or today_jst()
    if not ai_enabled():
        return JobResult(True, message="AI is switched off: admins add today's topics by hand.")
    if topics_on(day):
        return JobResult(True, message=f"Topics for {day} already exist: nothing to do.")
    headlines = fetch_headlines(day)
    if not headlines:
        return JobResult(False, message="No recent headlines in the news feeds.")
    try:
        drafts = draft_topics(headlines)
    except AIError as error:
        current_app.logger.warning("Hot topics: %s", error)
        return JobResult(False, message=str(error))
    return _save_drafts(day, drafts)


def _save_drafts(day: date, drafts: list[dict]) -> JobResult:
    for position, draft in enumerate(drafts, start=1):
        words = draft.pop("vocab")
        topic = HotTopic(topic_date=day, position=position, status=TopicStatus.DRAFT, **draft)
        topic.vocab = [HotTopicVocab(sort_order=n, **w) for n, w in enumerate(words, start=1)]
        db.session.add(topic)
    db.session.commit()
    return JobResult(True, created=len(drafts), message=f"{len(drafts)} draft topics for {day}.")


# ---------- AI_PROVIDER=github: GitHub Actions calls Gemini ----------


def prepare(day: date | None = None) -> dict:
    """05:00, step 1: what GitHub should send to Gemini, or why it should not.

    action "ask_ai": GitHub calls Gemini with `request` and gives the answer to
    save_answer(). action "done": nothing for GitHub to do (see message).
    """
    day = day or today_jst()
    provider = current_app.config["AI_PROVIDER"]
    if provider == "gemini":  # this server can call Gemini itself
        result = generate(day)
        return {"ok": result.ok, "action": "done", "date": day, "message": result.message}
    if provider != "github":
        return {"ok": True, "action": "done", "date": day,
                "message": "AI is switched off: admins add today's topics by hand."}  # fmt: skip
    if topics_on(day):
        return {"ok": True, "action": "done", "date": day,
                "message": f"Topics for {day} already exist: nothing to do."}  # fmt: skip
    headlines = fetch_headlines(day)
    if not headlines:
        return {"ok": False, "action": "done", "date": day,
                "message": "No recent headlines in the news feeds."}  # fmt: skip
    return {
        "ok": True,
        "action": "ask_ai",
        "date": day,
        "message": f"Ask Gemini about {len(headlines)} headlines.",
        "model": current_app.config["GEMINI_MODEL"],
        "request": gemini_request(build_prompt(headlines), SCHEMA),
        "headlines": [
            {"title": h.title, "url": h.url, "published": h.published} for h in headlines
        ],
    }


def allowed_hosts() -> set[str]:
    """Links may only point to our news sources (the feeds' sites)."""
    feeds = current_app.config["HOT_TOPIC_FEEDS"]
    return set(SOURCE_NAMES) | {urlparse(url).hostname or "" for url in feeds}


def save_answer(day: date, headlines: list[dict], response: dict) -> JobResult:
    """05:00, step 2: check Gemini's answer (sent back by GitHub) and save the drafts."""
    if current_app.config["AI_PROVIDER"] != "github":
        return JobResult(False, message="AI_PROVIDER is not github: answer not accepted.")
    if topics_on(day):
        return JobResult(True, message=f"Topics for {day} already exist: nothing to do.")
    hosts = allowed_hosts()
    for headline in headlines:
        url = urlparse(headline["url"])
        if url.scheme not in ("http", "https") or url.hostname not in hosts:
            return JobResult(False, message=f"Not one of our news sources: {headline['url'][:100]}")
    listed = [Headline(h["title"], h["url"], h.get("published")) for h in headlines]
    try:
        drafts = clean_answer(read_answer(response), listed)
    except AIError as error:
        current_app.logger.warning("Hot topics: %s", error)
        return JobResult(False, message=str(error))
    return _save_drafts(day, drafts)


def publish_drafts(day: date | None = None) -> JobResult:
    """07:00 job: publish the day's drafts nobody has checked yet (HLD fallback)."""
    day = day or today_jst()
    drafts = [t for t in topics_on(day) if t.status == TopicStatus.DRAFT]
    for topic in drafts:
        topic.status = TopicStatus.PUBLISHED
        topic.published_at = now_utc()
    db.session.commit()
    return JobResult(True, published=len(drafts), message=f"Published {len(drafts)} topics.")
