"""AI helper for the daily hot topics (step 3.3).

Only one provider for now: Google Gemini, on its FREE tier (no payment card).
Settings (see config.py):
    AI_PROVIDER     "none" (default: no AI, admins write topics by hand) or "gemini"
    GEMINI_API_KEY  from https://aistudio.google.com  (only in .env / Render, never in git)
    GEMINI_MODEL    default "gemini-3.5-flash"

Free-tier facts to remember: Google may use what we send to improve its products
(we only send public news headlines and public official school pages, never user
data), and its limits can change.
So every problem becomes an AIError, and the site keeps working without AI.

Another provider (e.g. Claude) can be added later as one more branch in generate_json().
"""

import json
import logging
import ssl
import urllib.error
import urllib.request

import certifi
from flask import current_app

TLS = ssl.create_default_context(cafile=certifi.where())
log = logging.getLogger(__name__)
GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"


class AIError(Exception):
    """The AI could not give a usable answer. The message is safe to show to admins."""


def ai_enabled() -> bool:
    config = current_app.config
    return config["AI_PROVIDER"] == "gemini" and bool(config["GEMINI_API_KEY"])


def generate_json(prompt: str, schema: dict) -> dict:
    """Ask the AI and get back JSON that follows `schema`. Raises AIError."""
    if not ai_enabled():
        raise AIError("AI is switched off (AI_PROVIDER=none).")
    config = current_app.config
    answer = _post(
        GEMINI_URL.format(model=config["GEMINI_MODEL"]),
        gemini_request(prompt, schema),
        {"x-goog-api-key": config["GEMINI_API_KEY"]},
    )
    return read_answer(answer)


def gemini_request(prompt: str, schema: dict) -> dict:
    """The request body Gemini expects. Also sent to GitHub (AI_PROVIDER=github)."""
    return {
        "contents": [{"role": "user", "parts": [{"text": prompt}]}],
        "generationConfig": {
            "responseMimeType": "application/json",
            "responseJsonSchema": schema,
            "temperature": 0.4,  # a little variety, but mostly the same style every day
            # Less "thinking" before answering: ~30 s instead of 2+ minutes, same quality
            # in our tests, and less likely to time out when the free tier is busy.
            "thinkingConfig": {"thinkingLevel": "low"},
        },
    }


def read_answer(response: dict) -> dict:
    """The JSON the model wrote, from Gemini's full response. Raises AIError."""
    try:
        text = response["candidates"][0]["content"]["parts"][0]["text"]
        answer = json.loads(text)
    except (KeyError, IndexError, TypeError, json.JSONDecodeError):
        raise AIError("The AI's answer was not in the expected format.") from None
    if not isinstance(answer, dict):
        raise AIError("The AI's answer was not in the expected format.")
    return answer


def _post(url: str, body: dict, headers: dict) -> dict:
    request = urllib.request.Request(
        url,
        data=json.dumps(body).encode(),
        headers={"Content-Type": "application/json", **headers},
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=180, context=TLS) as response:
            return json.load(response)
    except urllib.error.HTTPError as error:
        reason = _google_reason(error, secret=headers.get("x-goog-api-key", ""))
        log.warning("Gemini answered HTTP %s: %s", error.code, reason)
        if error.code == 429:
            raise AIError("The free AI limit is used up for now. Try again later.") from None
        if error.code in (401, 403):
            raise AIError(f"The AI key was refused. Check GEMINI_API_KEY. ({reason})") from None
        raise AIError(f"The AI service answered with error {error.code}: {reason}") from None
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError):
        raise AIError("Could not reach the AI service.") from None


def _google_reason(error: urllib.error.HTTPError, secret: str) -> str:
    """Google's explanation from the error body, e.g. "API key not valid".

    Never contains the key: if the text ever included it, it is cut out.
    """
    try:
        detail = json.loads(error.read() or b"{}").get("error", {})
        reason = f"{detail.get('status', '')} {detail.get('message', '')}".strip()
    except (ValueError, AttributeError, OSError):
        reason = ""
    reason = reason or str(error.reason)
    if secret:
        reason = reason.replace(secret, "[key hidden]")
    return reason[:300]
