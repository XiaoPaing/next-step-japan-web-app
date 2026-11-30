"""Sending emails.

MAIL_BACKEND decides where emails go:
  "console"  print them in the `flask run` terminal (development)
  "memory"   keep them in a list that tests can read (testing)
A real email service (Resend / Brevo) is added in step 2.4.

Emails are written in the user's preferred language (English or Japanese).
"""

import logging
from dataclasses import dataclass

from flask import current_app

from app.models import User

log = logging.getLogger(__name__)


@dataclass
class Email:
    to: str
    subject: str
    text: str


def outbox() -> list[Email]:
    """Emails sent with the "memory" backend (tests read this)."""
    return current_app.extensions.setdefault("nxtstep_outbox", [])


def send_email(to: str, subject: str, text: str) -> None:
    email = Email(to=to, subject=subject, text=text)
    backend = current_app.config["MAIL_BACKEND"]
    if backend == "memory":
        outbox().append(email)
    elif backend == "console":
        line = "=" * 60
        print(f"\n{line}\nEMAIL to {to}\nSubject: {subject}\n\n{text}\n{line}\n", flush=True)
    else:
        raise RuntimeError(f"Unknown MAIL_BACKEND '{backend}'")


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
