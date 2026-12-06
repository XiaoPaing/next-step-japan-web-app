"""AI helper for the daily hot topics (step 3.3).

Only one provider for now: Google Gemini, on its FREE tier (no payment card).
Settings (see config.py):
    AI_PROVIDER     "none" (default: no AI, admins write topics by hand) or "gemini"
    GEMINI_API_KEY  from https://aistudio.google.com  (only in .env / Render, never in git)
    GEMINI_MODEL    default "gemini-3.5-flash-lite"

Free-tier facts to remember: Google may use what we send to improve its products
(we only send public news headlines, never user data), and its limits can change.
So every problem becomes an AIError, and the site keeps working without AI.

Another provider (e.g. Claude) can be added later as one more branch in generate_json().
"""

import json
import ssl
import urllib.error
import urllib.request

import certifi
from flask import current_app

TLS = ssl.create_default_context(cafile=certifi.where())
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
    body = {
        "contents": [{"role": "user", "parts": [{"text": prompt}]}],
        "generationConfig": {
            "responseMimeType": "application/json",
            "responseJsonSchema": schema,
            "temperature": 0.4,  # a little variety, but mostly the same style every day
        },
    }
    answer = _post(
        GEMINI_URL.format(model=config["GEMINI_MODEL"]),
        body,
        {"x-goog-api-key": config["GEMINI_API_KEY"]},
    )
    try:
        text = answer["candidates"][0]["content"]["parts"][0]["text"]
        return json.loads(text)
    except (KeyError, IndexError, TypeError, json.JSONDecodeError):
        raise AIError("The AI's answer was not in the expected format.") from None


def _post(url: str, body: dict, headers: dict) -> dict:
    request = urllib.request.Request(
        url,
        data=json.dumps(body).encode(),
        headers={"Content-Type": "application/json", **headers},
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=60, context=TLS) as response:
            return json.load(response)
    except urllib.error.HTTPError as error:
        if error.code == 429:
            raise AIError("The free AI limit is used up for now. Try again later.") from None
        if error.code in (401, 403):
            raise AIError("The AI key was refused. Check GEMINI_API_KEY.") from None
        raise AIError(f"The AI service answered with error {error.code}.") from None
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError):
        raise AIError("Could not reach the AI service.") from None
