"""Data check job (step F.5): official pages -> confirmations and changes to review."""

import json

import pytest
import sqlalchemy as sa

from app.data_check import html_to_text
from app.models import AuditLog, ChangeProposal, JobRun, Major, SourcePage
from tests.test_admin import admin, catalog  # noqa: F401  (pytest fixtures)

SECRET = {"X-Job-Secret": "s" * 40}
J = "/internal/jobs/data-check"
FEES = "https://minato.example.ac.jp/fees"
PAGE = """<html><head><script>var x = 1;</script><style>p{}</style></head><body>
<h1>学費</h1><p>情報科学科 授業料 1,400,000円 / 入学金 200,000円</p>
<p>修業年限 4年。ここには学費についての説明が十分な長さで書かれています。</p></body></html>"""


@pytest.fixture
def setup(app, db, catalog, monkeypatch):  # noqa: F811
    monkeypatch.setitem(app.config, "JOB_SECRET", "s" * 40)
    major = db.session.get(Major, catalog.major.id)
    major.source_url = FEES
    db.session.commit()
    return catalog


def gemini(findings):
    """Gemini's full response wrapping our JSON answer."""
    text = json.dumps({"findings": findings}, ensure_ascii=False)
    return {"candidates": [{"content": {"parts": [{"text": text}]}}]}


def prepare(client, html=PAGE):
    res = client.post(
        f"{J}/prepare", json={"url": FEES, "kind": "html", "html": html}, headers=SECRET
    )
    assert res.status_code == 200
    return res.get_json()


def answer(client, findings):
    res = client.post(f"{J}/answer", json={"url": FEES, "gemini": gemini(findings)}, headers=SECRET)
    assert res.status_code == 200
    return res.get_json()


def page(db):
    return db.session.scalar(sa.select(SourcePage).where(SourcePage.url == FEES))


def ref(catalog):  # noqa: F811
    return f"majors:{catalog.major.id}"


def test_page_text_has_no_tags_or_scripts():
    text = html_to_text(PAGE)
    assert "授業料 1,400,000円" in text
    assert "var x" not in text and "<p>" not in text


def test_without_the_secret_nothing_answers(client, setup):
    assert client.post(f"{J}/pages").status_code == 404
    assert client.post(f"{J}/prepare", json={}).status_code == 404


def test_due_pages_are_the_records_source_pages(client, setup):
    urls = client.post(f"{J}/pages", headers=SECRET).get_json()["urls"]
    assert FEES in urls


def test_a_new_page_goes_to_the_ai_with_the_records_to_find(client, setup):
    result = prepare(client)

    assert result["action"] == "ask_ai"
    prompt = result["request"]["contents"][0]["parts"][0]["text"]
    assert ref(setup) in prompt and "情報科学科" in prompt
    assert '"tuition_yearly": 1380000' in prompt  # our current value
    assert "授業料 1,400,000円" in prompt  # the page text
    assert "var x" not in prompt


def test_a_different_value_becomes_a_change_to_review(client, db, setup):
    prepare(client)
    result = answer(
        client,
        [{"ref": ref(setup), "field": "tuition_yearly", "value": "1,400,000円",
          "quote": "情報科学科 授業料 1,400,000円"}],
    )  # fmt: skip

    assert result == {
        "ok": True, "proposals": 1, "confirmed": 0,
        "message": "1 changes to review, 0 records confirmed, 0 skipped",
    }  # fmt: skip
    p = db.session.scalar(sa.select(ChangeProposal))
    assert (p.field, p.old_value, p.new_value) == ("tuition_yearly", 1_380_000, 1_400_000)
    assert p.source == "crawler" and p.status == "pending"
    assert p.evidence_url == FEES
    assert p.evidence_quote == "情報科学科 授業料 1,400,000円"
    # Nothing went live by itself
    assert db.session.get(Major, setup.major.id).tuition_yearly == 1_380_000


def test_values_whose_quote_is_not_on_the_page_are_ignored(client, db, setup):
    prepare(client)
    result = answer(
        client,
        [
            {"ref": ref(setup), "field": "tuition_yearly", "value": "990000",
             "quote": "授業料 990,000円"},  # invented
            {"ref": "majors:999999", "field": "tuition_yearly", "value": "1400000",
             "quote": "授業料 1,400,000円"},  # not a record on this page
            {"ref": ref(setup), "field": "name_ja", "value": "x",
             "quote": "学費"},  # not a field we track
        ],
    )  # fmt: skip

    assert result["proposals"] == 0
    assert result["message"].endswith("3 skipped")
    assert db.session.scalar(sa.select(ChangeProposal)) is None


def test_same_values_confirm_the_record_and_skip_the_ai_next_time(client, db, setup):
    prepare(client)
    result = answer(
        client,
        [{"ref": ref(setup), "field": "tuition_yearly", "value": "1380000",
          "quote": "修業年限 4年"}],
    )  # fmt: skip
    assert result["confirmed"] == 1
    major = db.session.get(Major, setup.major.id)
    first_check = major.last_verified_at
    assert first_check is not None
    assert db.session.scalar(sa.select(AuditLog.action)) == "auto_verify"

    # Next week the page is the same: no AI, and "Last checked" moves on again.
    page(db).checked_at = None
    db.session.commit()
    again = prepare(client)
    assert again["action"] == "done"
    assert again["message"].startswith("Unchanged; 1 records")
    db.session.expire_all()
    assert db.session.get(Major, setup.major.id).last_verified_at > first_check


def test_a_changed_page_is_read_again(client, setup):
    prepare(client)
    answer(client, [])
    changed = PAGE.replace("1,400,000", "1,450,000")
    assert prepare(client, changed)["action"] == "ask_ai"


def test_a_rejected_value_is_not_proposed_again(client, db, setup):
    prepare(client)
    finding = [{"ref": ref(setup), "field": "tuition_yearly", "value": "1400000",
                "quote": "授業料 1,400,000円"}]  # fmt: skip
    answer(client, finding)
    db.session.scalar(sa.select(ChangeProposal)).status = "rejected"
    db.session.commit()

    page(db).answered = False  # as if the page changed and was read again
    db.session.commit()
    assert answer(client, finding)["proposals"] == 0


def test_a_pdf_goes_to_the_ai_as_a_file(client, setup):
    res = client.post(
        f"{J}/prepare", json={"url": FEES, "kind": "pdf", "sha256": "a" * 64}, headers=SECRET
    )
    parts = res.get_json()["request"]["contents"][0]["parts"]
    assert parts[0] == {"pdf_goes_here": True}  # GitHub puts the PDF here


def test_the_run_summary_shows_on_the_dashboard(client, db, setup):
    body = {"pages": 12, "asked_ai": 3, "proposals": 2, "failed": 1, "problems": "x: HTTP 403"}
    assert client.post(f"{J}/finish", json=body, headers=SECRET).status_code == 204
    run = db.session.scalar(sa.select(JobRun).where(JobRun.job == "data_check"))
    assert run.ok is True  # one page refusing downloads is normal
    assert (
        run.message == "12 pages checked, 3 read by AI, 2 changes to review, 1 failed: x: HTTP 403"
    )
