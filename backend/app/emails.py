"""Sending emails.

MAIL_BACKEND decides where emails go:
  "console"  print them in the `flask run` terminal (development)
  "memory"   keep them in a list that tests can read (testing)
  "brevo"    really send them with Brevo (https://brevo.com, free plan: 300 a day),
             using BREVO_API_KEY. Works with a single verified sender address
             (e.g. a Gmail address), no own domain needed.
  "resend"   really send them with Resend (https://resend.com, free plan: 100 a day),
             using RESEND_API_KEY. Needs your own domain to email other people.

Emails are written in the user's preferred language (English or Japanese).
"""

import json
import logging
import urllib.request
from dataclasses import dataclass, field
from email.utils import parseaddr

from flask import current_app

from app.models import User

log = logging.getLogger(__name__)

RESEND_URL = "https://api.resend.com/emails"
BREVO_URL = "https://api.brevo.com/v3/smtp/email"


@dataclass
class Email:
    to: str
    subject: str
    text: str
    headers: dict[str, str] = field(default_factory=dict)


def outbox() -> list[Email]:
    """Emails sent with the "memory" backend (tests read this)."""
    return current_app.extensions.setdefault("nxtstep_outbox", [])


def send_email(to: str, subject: str, text: str, headers: dict[str, str] | None = None) -> None:
    email = Email(to=to, subject=subject, text=text, headers=headers or {})
    backend = current_app.config["MAIL_BACKEND"]
    if backend == "memory":
        outbox().append(email)
    elif backend == "console":
        line = "=" * 60
        print(f"\n{line}\nEMAIL to {to}\nSubject: {subject}\n\n{text}\n{line}\n", flush=True)
    elif backend == "brevo":
        _send_with_brevo(email)
    elif backend == "resend":
        _send_with_resend(email)
    else:
        raise RuntimeError(f"Unknown MAIL_BACKEND '{backend}'")


def _post_json(url: str, body: dict, headers: dict[str, str]) -> int:
    """One HTTPS request to an email service. Raises an error if the service refuses."""
    request = urllib.request.Request(
        url,
        data=json.dumps(body).encode(),
        headers={"Content-Type": "application/json", "User-Agent": "NxtStep", **headers},
        method="POST",
    )
    with urllib.request.urlopen(request, timeout=15) as response:  # noqa: S310 (fixed https URL)
        return response.status


def _send_with_brevo(email: Email) -> None:
    name, address = parseaddr(current_app.config["MAIL_FROM"])
    body: dict = {
        "sender": {"name": name or "NxtStep", "email": address},
        "to": [{"email": email.to}],
        "subject": email.subject,
        "textContent": email.text,
    }
    if email.headers:
        body["headers"] = email.headers
    status = _post_json(BREVO_URL, body, {"api-key": current_app.config["BREVO_API_KEY"]})
    log.info("Email sent with Brevo: %s", status)


def _send_with_resend(email: Email) -> None:
    body: dict = {
        "from": current_app.config["MAIL_FROM"],
        "to": [email.to],
        "subject": email.subject,
        "text": email.text,
    }
    if email.headers:
        body["headers"] = email.headers
    auth = {"Authorization": f"Bearer {current_app.config['RESEND_API_KEY']}"}
    log.info("Email sent with Resend: %s", _post_json(RESEND_URL, body, auth))


def frontend_link(path: str) -> str:
    return current_app.config["FRONTEND_ORIGIN"].rstrip("/") + path


# ---------- Templates ----------

TEMPLATES = {
    "verify": {
        "en": (
            "Confirm your NxtStep email address",
            "Hi {name},\n\n"
            "Welcome to NxtStep! Please confirm your email address:\n\n{link}\n\n"
            "This link works for 3 days. If you didn't create an account, ignore this email.\n\n"
            "NxtStep (Group 6 graduation project)",
        ),
        "ja": (
            "【NxtStep】メールアドレスの確認",
            "{name} さん\n\n"
            "NxtStepへようこそ！下のリンクからメールアドレスを確認してください。\n\n{link}\n\n"
            "リンクの有効期限は3日間です。心当たりがない場合は、このメールを無視してください。\n\n"
            "NxtStep（6班 卒業制作）",
        ),
    },
    "reset": {
        "en": (
            "Reset your NxtStep password",
            "Hi {name},\n\n"
            "Someone (hopefully you) asked to reset your password. Choose a new one here:\n\n"
            "{link}\n\n"
            "This link works for 1 hour and only once. If you didn't ask, ignore this email: "
            "your password stays the same.\n\n"
            "NxtStep (Group 6 graduation project)",
        ),
        "ja": (
            "【NxtStep】パスワードの再設定",
            "{name} さん\n\n"
            "パスワード再設定のリクエストを受け付けました。下のリンクから新しいパスワードを"
            "設定してください。\n\n{link}\n\n"
            "リンクの有効期限は1時間で、1回だけ使えます。心当たりがない場合は、このメールを"
            "無視してください。パスワードは変わりません。\n\n"
            "NxtStep（6班 卒業制作）",
        ),
    },
}


def _send_template(user: User, template: str, link: str) -> None:
    lang = "ja" if user.preferred_lang == "ja" else "en"
    subject, body = TEMPLATES[template][lang]
    send_email(user.email, subject, body.format(name=user.display_name, link=link))


def send_verification_email(user: User, token: str) -> None:
    _send_template(user, "verify", frontend_link(f"/verify-email?token={token}"))


def send_password_reset_email(user: User, token: str) -> None:
    _send_template(user, "reset", frontend_link(f"/reset-password?token={token}"))
