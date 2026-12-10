"""Data check job (step F.5): keep fees and dates up to date without typing them.

Every day GitHub Actions checks a few official pages (each page about once a week):

  1. pages()         which pages are due: the source_url of majors, admission routes
                     and scholarships, oldest check first
  2. GitHub downloads the page (HTML or PDF)
  3. prepare_page()  HTML: we turn it into plain text and fingerprint it (a hash).
                     - same fingerprint as last time, and last time the AI confirmed our
                       values -> "Last checked" moves to today, no AI needed
                     - new or changed -> the request for Gemini: "find these values"
  4. GitHub sends the request to Gemini (Google refuses calls from our Render server)
  5. save_answer()   checks every value Gemini reports:
                     - the record must use this page, and the field must be one we track
                     - the value must pass the same checks as the admin form
                     - the quote Gemini gives must really be on the page (HTML)
                     - same as ours -> confirmed; different -> a change proposal
                       ("Found automatically") for an admin to approve

Nothing Gemini finds goes live by itself: an admin approves each change. Only public
page content is sent to Gemini, never user data.
"""

import hashlib
import json
import re
import uuid
from datetime import UTC, datetime, timedelta
from html.parser import HTMLParser

import sqlalchemy as sa
from flask import current_app
from marshmallow import ValidationError

from app.admin.changes import MODELS, SCHEMAS, as_json
from app.ai import AIError, read_answer
from app.extensions import db
from app.models import AuditLog, ChangeProposal, SourcePage
from app.models.enums import ProposalSource, ProposalStatus, PublishStatus

# The values the AI looks for, per table. Names and descriptions are left to people.
TRACKED: dict[str, list[str]] = {
    "majors": ["tuition_yearly", "entrance_fee", "duration_years", "capacity", "intl_quota"],
    "admissions": ["application_start", "application_end", "exam_date", "result_date"],
    "scholarships": ["amount", "reduction_rate", "application_start", "application_end"],
}
FIELD_HELP = {
    "tuition_yearly": "first-year fees in yen WITHOUT the entrance fee: the first-year total "
    "(1年次納入金合計 / 初年度納入金) minus 入学金. Use first-year figures, not 2nd year",
    "entrance_fee": "entrance fee (入学金) in yen",
    "duration_years": "length of study in years (修業年限)",
    "capacity": "number of students admitted per year (入学定員)",
    "intl_quota": "places for international students (留学生 募集人員)",
    "application_start": "first day of the application period (出願期間), YYYY-MM-DD",
    "application_end": "last day of the application period (出願期間), YYYY-MM-DD",
    "exam_date": "exam day (試験日), YYYY-MM-DD",
    "result_date": "result announcement day (合格発表), YYYY-MM-DD",
    "amount": "amount in yen (monthly, yearly or one-time, as the scholarship states)",
    "reduction_rate": "tuition reduction in percent (e.g. 30 for 30%)",
}
RECHECK_AFTER = timedelta(days=6)
MAX_TEXT = 60_000  # characters of page text sent to the AI
PDF_PLACEHOLDER = {"pdf_goes_here": True}  # GitHub swaps this for the PDF itself


# ---------- 1. Which pages are due ----------


def _tracked_urls() -> dict[str, list[tuple[str, int]]]:
    """url -> [(table, id), ...] for every record (not archived) that has a source page."""
    urls: dict[str, list[tuple[str, int]]] = {}
    for table in TRACKED:
        model = MODELS[table]
        rows = db.session.execute(
            sa.select(model.id, model.source_url).where(
                model.source_url.is_not(None), model.status != PublishStatus.ARCHIVED
            )
        )
        for record_id, url in rows:
            urls.setdefault(url, []).append((table, record_id))
    return urls


def pages(limit: int) -> list[str]:
    """Up to `limit` pages to check now: never checked first, then the oldest."""
    urls = _tracked_urls()
    checked = dict(db.session.execute(sa.select(SourcePage.url, SourcePage.checked_at)).all())
    cutoff = datetime.now(UTC) - RECHECK_AFTER
    due = [u for u in urls if checked.get(u) is None or checked[u] < cutoff]
    due.sort(key=lambda u: (checked.get(u) is not None, checked.get(u) or datetime.min))
    return due[:limit]


# ---------- 3. Prepare one page ----------


class _TextOnly(HTMLParser):
    SKIP = {"script", "style", "noscript", "svg", "template"}

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.parts: list[str] = []
        self.skipping = 0

    def handle_starttag(self, tag, attrs):
        if tag in self.SKIP:
            self.skipping += 1

    def handle_endtag(self, tag):
        if tag in self.SKIP and self.skipping:
            self.skipping -= 1

    def handle_data(self, data):
        if not self.skipping:
            self.parts.append(data)


def html_to_text(html: str) -> str:
    """The words on a page, without tags, scripts or extra spaces."""
    parser = _TextOnly()
    parser.feed(html)
    return squash(" ".join(parser.parts))


def squash(text: str) -> str:
    """Spaces normalised, and full-width digits/commas made ASCII, for comparing quotes."""
    text = text.translate(str.maketrans("０１２３４５６７８９，．", "0123456789,."))
    return re.sub(r"\s+", " ", text).strip()


def _label(table: str, obj) -> dict:
    """What the AI needs to find the record on the page."""
    if table == "majors":
        return {"school": obj.school.name_ja, "faculty": obj.faculty_ja, "name": obj.name_ja}
    if table == "admissions":
        major = obj.major
        return {"school": major.school.name_ja, "major": major.name_ja, "route": obj.name_ja}
    return {"scholarship": obj.name_ja, "provider": obj.provider_ja}


def prepare_page(url: str, kind: str, html: str | None, sha256: str | None) -> dict:
    """Decide what to do with a downloaded page. Returns {"action": "done"|"ask_ai", ...}."""
    records = _tracked_urls().get(url)
    if not records:
        return {"action": "done", "message": "No record uses this page any more."}
    page = db.session.scalar(sa.select(SourcePage).where(SourcePage.url == url))
    if page is None:
        page = SourcePage(url=url, kind=kind)
        db.session.add(page)

    if kind == "html":
        text = html_to_text(html or "")
        if len(text) < 50:
            return _finish(page, "done", "The page has almost no text (maybe it needs JavaScript).")
        fingerprint = hashlib.sha256(text.encode()).hexdigest()
    else:
        text, fingerprint = None, sha256

    now = datetime.now(UTC)
    if page.content_hash == fingerprint and page.answered:
        verified = _auto_verify(page.confirmed, records)
        page.checked_at = now
        return _finish(page, "done", f"Unchanged; {verified} records marked as checked.")

    if page.content_hash != fingerprint:
        page.changed_at = now
    page.kind, page.content_hash, page.answered = kind, fingerprint, False
    page.text = text[:MAX_TEXT] if text else None
    db.session.commit()
    return {
        "action": "ask_ai",
        "message": "New or changed: ask the AI.",
        "model": current_app.config["GEMINI_MODEL"],
        "request": _request(records, page.text),
    }


def _finish(page: SourcePage, action: str, message: str) -> dict:
    page.checked_at = page.checked_at or datetime.now(UTC)
    page.message = message[:300]
    db.session.commit()
    return {"action": action, "message": message}


def _request(records: list[tuple[str, int]], text: str | None) -> dict:
    items = []
    for table, record_id in records:
        obj = db.session.get(MODELS[table], record_id)
        current = as_json(table, obj)
        items.append(
            {
                "ref": f"{table}:{record_id}",
                **_label(table, obj),
                "fields": {f: current.get(f) for f in TRACKED[table]},
            }
        )
    fields = sorted({f for t, _ in records for f in TRACKED[t]})
    prompt = (
        "You read an official page of a Japanese school or scholarship provider. "
        "For each record below, find the current value of each listed field ON THIS PAGE.\n"
        "Rules:\n"
        "- Report a value only if the page clearly states it for that exact record "
        "(same school, same department or route, the newest year shown).\n"
        "- Copy a short exact quote from the page (max 150 characters) that contains the value.\n"
        "- Leave a field out if the page does not state it. Never guess or use other knowledge.\n"
        "- Report EVERY field you find for EVERY record, also when it equals the current "
        "value: an equal value confirms our data, so it is just as important.\n"
        "- Money as a plain number of yen (1291900). Dates as YYYY-MM-DD.\n"
        "Fields:\n"
        + "\n".join(f"- {f}: {FIELD_HELP[f]}" for f in fields)
        + "\n\nRecords (current values; null = we don't know yet):\n"
        + json.dumps(items, ensure_ascii=False)
    )
    if text is not None:
        parts = [{"text": prompt + "\n\nThe page:\n" + text}]
    else:
        parts = [PDF_PLACEHOLDER, {"text": prompt}]
    schema = {
        "type": "object",
        "properties": {
            "findings": {
                "type": "array",
                "items": {
                    "type": "object",
                    "properties": {
                        "ref": {"type": "string"},
                        "field": {"type": "string", "enum": fields},
                        "value": {"type": "string"},
                        "quote": {"type": "string"},
                    },
                    "required": ["ref", "field", "value", "quote"],
                },
            }
        },
        "required": ["findings"],
    }
    return {
        "contents": [{"role": "user", "parts": parts}],
        "generationConfig": {
            "responseMimeType": "application/json",
            "responseJsonSchema": schema,
            "temperature": 0,  # reading facts: always the same answer
            "thinkingConfig": {"thinkingLevel": "low"},
        },
    }


# ---------- 5. Check the AI's answer ----------


def save_answer(url: str, gemini: dict) -> dict:
    """Turn Gemini's findings into confirmations and change proposals."""
    page = db.session.scalar(sa.select(SourcePage).where(SourcePage.url == url))
    records = set(_tracked_urls().get(url, []))
    if page is None or not records:
        return {"ok": False, "proposals": 0, "confirmed": 0, "message": "Unknown page."}
    try:
        findings = read_answer(gemini).get("findings", [])
    except AIError as error:
        page.message = str(error)[:300]
        db.session.commit()
        return {"ok": False, "proposals": 0, "confirmed": 0, "message": str(error)}

    page_text = squash(page.text) if page.text else None
    good: dict[tuple[str, int], dict[str, tuple[object, str]]] = {}
    skipped = 0
    for f in findings if isinstance(findings, list) else []:
        try:
            table, record_id = str(f["ref"]).split(":")
            key, field = (table, int(record_id)), str(f["field"])
            value, quote = _clean(str(f["value"])), squash(str(f["quote"]))[:500]
        except (KeyError, ValueError, TypeError):
            skipped += 1
            continue
        if key not in records or field not in TRACKED.get(table, []):
            skipped += 1  # not a record on this page, or not a field we track
            continue
        if not quote or (page_text is not None and quote not in page_text):
            skipped += 1  # the quote is not on the page: don't trust the value
            continue
        try:
            loaded = SCHEMAS[table](partial=True).load({field: value})
        except ValidationError:
            skipped += 1
            continue
        good.setdefault(key, {})[field] = (as_json(table, loaded).get(field), quote)

    change_set = str(uuid.uuid4())
    proposals, confirmed = 0, []
    for (table, record_id), fields in good.items():
        obj = db.session.get(MODELS[table], record_id)
        current = as_json(table, obj)
        new = 0
        for field, (value, quote) in fields.items():
            old = current.get(field)
            if old != value:
                new += _propose(table, obj, field, old, value, quote, url, change_set)
        known = [f for f in TRACKED[table] if current.get(f) is not None]
        if new == 0 and known and all(f in fields for f in known):
            confirmed.append(f"{table}:{record_id}")
        proposals += new

    verified = _auto_verify(confirmed, list(records))
    page.confirmed, page.answered = confirmed, True
    page.checked_at = datetime.now(UTC)
    page.message = f"{proposals} changes to review, {verified} records confirmed, {skipped} skipped"
    db.session.commit()
    return {"ok": True, "proposals": proposals, "confirmed": verified, "message": page.message}


def _clean(value: str) -> str:
    """'1,291,900円' -> '1291900'; dates and other text unchanged."""
    v = squash(value)
    if re.fullmatch(r"[¥￥]?\s*[\d,]+\s*(円|yen)?", v, re.I):
        return re.sub(r"[^\d]", "", v)
    return v


def _propose(table, obj, field, old, new, quote, url, change_set) -> int:
    """One proposal, unless an admin already handles this field or rejected this value."""
    same_field = sa.and_(
        ChangeProposal.target_table == table,
        ChangeProposal.target_id == obj.id,
        ChangeProposal.field == field,
    )
    others = db.session.scalars(sa.select(ChangeProposal).where(same_field)).all()
    pending = [p for p in others if p.status == ProposalStatus.PENDING]
    if any(p.source != ProposalSource.CRAWLER for p in pending):
        return 0  # an admin's own change waits for review: don't mix in
    if any(p.status == ProposalStatus.REJECTED and p.new_value == new for p in others):
        return 0  # an admin already said no to this exact value
    for p in pending:  # an older automatic finding of the same field
        db.session.delete(p)
    db.session.add(
        ChangeProposal(
            change_set_id=change_set,
            target_table=table,
            target_id=obj.id,
            field=field,
            old_value=old,
            new_value=new,
            source=ProposalSource.CRAWLER,
            evidence_url=url,
            evidence_quote=quote,
        )
    )
    return 1


def _auto_verify(confirmed: list[str], records: list[tuple[str, int]]) -> int:
    """Records whose values the page confirms: "Last checked" becomes now."""
    on_page = {f"{t}:{i}" for t, i in records}
    now, count = datetime.now(UTC), 0
    for ref in confirmed:
        if ref not in on_page:
            continue
        table, record_id = ref.split(":")
        obj = db.session.get(MODELS[table], int(record_id))
        if obj is None or obj.status != PublishStatus.PUBLISHED:
            continue  # drafts are checked by a person when they are published
        obj.last_verified_at = now
        db.session.add(
            AuditLog(
                admin_id=None,
                action="auto_verify",
                target_table=table,
                target_id=obj.id,
                details={"source_url": obj.source_url},
            )
        )
        count += 1
    return count
