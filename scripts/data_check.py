"""Data check job (step F.5): run by GitHub Actions every day (.github/workflows/data-check.yml).

For each official page that is due (about once a week per page):
  1. download it (HTML or PDF)
  2. send it to our server, which says "unchanged" or gives the request for Gemini
  3. ask Gemini (Google refuses Gemini calls from our Render server, not from GitHub)
  4. give Gemini's answer to our server, which saves changes for an admin to review

Needs environment variables: API_ORIGIN, JOB_SECRET, GEMINI_API_KEY.
Only the Python standard library. The key is never printed.
"""

from __future__ import annotations

import base64
import hashlib
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request

API = os.environ.get("API_ORIGIN", "").rstrip("/")
SECRET = os.environ.get("JOB_SECRET", "")
KEY = os.environ.get("GEMINI_API_KEY", "")
PAGES_PER_RUN = int(os.environ.get("PAGES_PER_RUN", "15"))
USER_AGENT = "NxtStepBot/1.0 (student school-information site; checks each page once a week)"
MAX_BYTES = 15 * 1024 * 1024
GEMINI = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"


def call(url: str, body: dict | None = None, headers: dict | None = None, timeout=120):
    """POST JSON (or GET without body); returns (status, bytes, content-type)."""
    data = json.dumps(body, ensure_ascii=False).encode() if body is not None else None
    request = urllib.request.Request(url, data=data, method="POST" if data else "GET")
    for k, v in (headers or {}).items():
        request.add_header(k, v)
    if data:
        request.add_header("Content-Type", "application/json")
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            return (
                response.status,
                response.read(MAX_BYTES + 1),
                response.headers.get("Content-Type", ""),
            )
    except urllib.error.HTTPError as error:
        return error.code, error.read(), ""
    except (urllib.error.URLError, TimeoutError, OSError) as error:
        return 0, str(error).encode(), ""


def server(path: str, body: dict | None = None) -> dict:
    """Our server. The free Render server may be asleep: retry a few times."""
    for attempt in range(4):
        status, data, _ = call(f"{API}/internal/jobs{path}", body or {}, {"X-Job-Secret": SECRET})
        if status in (200, 204):
            return json.loads(data or b"{}")
        if 400 <= status < 500:
            raise RuntimeError(f"server answered {status}: {data[:200]!r}")
        time.sleep(30 * (attempt + 1))
    raise RuntimeError(f"server not reachable ({path})")


def decode(raw: bytes, content_type: str) -> str:
    """HTML bytes -> text, using the page's charset (many Japanese sites use Shift_JIS)."""
    match = re.search(r"charset=([\w-]+)", content_type, re.I) or re.search(
        rb"<meta[^>]+charset=[\"']?([\w-]+)", raw[:4000], re.I
    )
    charset = match.group(1) if match else "utf-8"
    charset = charset.decode() if isinstance(charset, bytes) else charset
    try:
        return raw.decode(charset, errors="replace")
    except LookupError:
        return raw.decode("utf-8", errors="replace")


def ask_gemini(model: str, request: dict) -> tuple[dict | None, str]:
    """Gemini's response, or (None, reason). The free tier is sometimes busy: retry."""
    reason = ""
    for _attempt in range(3):
        status, data, _ = call(
            GEMINI.format(model=model), request, {"x-goog-api-key": KEY}, timeout=240
        )
        if status == 200:
            return json.loads(data), ""
        try:
            error = json.loads(data).get("error", {})
            reason = f"HTTP {status} {error.get('status', '')} {error.get('message', '')}"
        except ValueError:
            reason = f"HTTP {status}"
        reason = reason.replace(KEY, "[key hidden]")[:200] if KEY else reason[:200]
        if status in (400, 401, 403, 404):
            break
        time.sleep(60)
    return None, reason


def check_page(url: str, totals: dict) -> None:
    status, raw, content_type = call(url, headers={"User-Agent": USER_AGENT}, timeout=60)
    if status != 200:
        raise RuntimeError(f"download failed (HTTP {status})")
    if len(raw) > MAX_BYTES:
        raise RuntimeError("file too large")
    is_pdf = "pdf" in content_type.lower() or raw[:5] == b"%PDF-"
    if is_pdf:
        body = {"url": url, "kind": "pdf", "sha256": hashlib.sha256(raw).hexdigest()}
    else:
        body = {"url": url, "kind": "html", "html": decode(raw, content_type)[:1_200_000]}

    prepared = server("/data-check/prepare", body)
    print(f"  {prepared['message']}")
    if prepared["action"] != "ask_ai":
        return
    if not KEY:
        raise RuntimeError("GEMINI_API_KEY secret is missing on GitHub")

    request = prepared["request"]
    if is_pdf:  # the server leaves a placeholder; the PDF goes there
        for i, part in enumerate(request["contents"][0]["parts"]):
            if part.get("pdf_goes_here"):
                pdf = base64.b64encode(raw).decode()
                request["contents"][0]["parts"][i] = {
                    "inline_data": {"mime_type": "application/pdf", "data": pdf}
                }
    totals["asked_ai"] += 1
    gemini, reason = ask_gemini(prepared["model"], request)
    if gemini is None:
        raise RuntimeError(f"Gemini: {reason}")
    result = server("/data-check/answer", {"url": url, "gemini": gemini})
    print(f"  {result['message']}")
    totals["proposals"] += result.get("proposals", 0)
    time.sleep(15)  # stay well under the free tier's requests per minute


def main() -> int:
    if not API or not SECRET:
        print("API_ORIGIN and JOB_SECRET are needed.")
        return 1
    urls = server(f"/data-check/pages?limit={PAGES_PER_RUN}")["urls"]
    print(f"{len(urls)} pages due")
    totals = {"pages": 0, "asked_ai": 0, "proposals": 0, "failed": 0}
    problems: list[str] = []
    for url in urls:
        print(url)
        totals["pages"] += 1
        try:
            check_page(url, totals)
        except (RuntimeError, KeyError, ValueError) as error:
            totals["failed"] += 1
            problems.append(f"{url}: {error}")
            print(f"  FAILED: {error}")
    server("/data-check/finish", {**totals, "problems": "; ".join(problems)[:600]})
    print(json.dumps(totals))
    # Red X (GitHub emails you) only when most pages failed: one blocked site is normal.
    return 1 if totals["failed"] > max(2, totals["pages"] // 3) else 0


if __name__ == "__main__":
    sys.exit(main())
