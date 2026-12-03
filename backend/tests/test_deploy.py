"""Production settings (step 2.5): config checks, proxies, real email services.

These tests don't need the database and never really send an email.
"""

import pytest
from flask import Flask, jsonify, request

from app import emails
from app.config import ProductionConfig


def production(monkeypatch, **values):
    good = {
        "SECRET_KEY": "x" * 40,
        "SQLALCHEMY_DATABASE_URI": "postgresql+psycopg://u:p@host/db",
        "FRONTEND_ORIGIN": "https://nxtstep.vercel.app",
        "MAIL_BACKEND": "brevo",
        "BREVO_API_KEY": "key",
        "JOB_SECRET": "j" * 40,
    }
    for key, value in {**good, **values}.items():
        monkeypatch.setattr(ProductionConfig, key, value)


def test_production_starts_with_real_settings(monkeypatch):
    production(monkeypatch)
    ProductionConfig.check()  # no error


@pytest.mark.parametrize(
    ("values", "message"),
    [
        ({"SECRET_KEY": "short"}, "SECRET_KEY"),
        ({"FRONTEND_ORIGIN": "http://localhost:5173"}, "FRONTEND_ORIGIN"),
        ({"BREVO_API_KEY": ""}, "BREVO_API_KEY"),
        ({"MAIL_BACKEND": "resend", "RESEND_API_KEY": ""}, "RESEND_API_KEY"),
        ({"JOB_SECRET": "too-short"}, "JOB_SECRET"),
    ],
)
def test_production_refuses_to_start_with_bad_settings(monkeypatch, values, message):
    production(monkeypatch, **values)
    with pytest.raises(RuntimeError, match=message):
        ProductionConfig.check()


def test_proxy_fix_finds_the_visitors_address():
    from werkzeug.middleware.proxy_fix import ProxyFix

    app = Flask(__name__)
    app.add_url_rule(
        "/ip", view_func=lambda: jsonify(ip=request.remote_addr, https=request.is_secure)
    )
    app.wsgi_app = ProxyFix(app.wsgi_app, x_for=2, x_proto=1)
    # Visitor -> Vercel (adds the visitor) -> Render (adds Vercel) -> our app
    headers = {"X-Forwarded-For": "1.1.1.1, 2.2.2.2, 76.76.21.21", "X-Forwarded-Proto": "https"}

    data = app.test_client().get("/ip", headers=headers).get_json()

    # Only the last 2 entries are trusted; "1.1.1.1" could be faked by the visitor.
    assert data == {"ip": "2.2.2.2", "https": True}


def test_the_app_uses_proxy_count(app, monkeypatch):
    from app import create_app

    monkeypatch.setattr("app.config.TestingConfig.PROXY_COUNT", 2)
    proxied = create_app("testing")
    assert type(proxied.wsgi_app).__name__ == "ProxyFix"
    assert type(app.wsgi_app).__name__ != "ProxyFix"  # default: 0 = no proxy


@pytest.fixture
def sent(app, monkeypatch):
    """Catch what would be sent to the email service."""
    calls = []
    monkeypatch.setattr(
        emails, "_post_json", lambda url, body, headers: calls.append((url, body, headers)) or 201
    )
    # The app is shared by all tests: put its settings back afterwards.
    keys = ["MAIL_BACKEND", "MAIL_FROM", "BREVO_API_KEY", "RESEND_API_KEY"]
    saved = {key: app.config[key] for key in keys}
    app.config["MAIL_FROM"] = "NxtStep <nxtstep.team@gmail.com>"
    with app.app_context():
        yield calls
    app.config.update(saved)


def test_brevo_request(app, sent):
    app.config.update(MAIL_BACKEND="brevo", BREVO_API_KEY="brevo-key")
    emails.send_email("a@example.com", "Hi", "Body", {"List-Unsubscribe": "<https://x>"})

    [(url, body, headers)] = sent
    assert url == "https://api.brevo.com/v3/smtp/email"
    assert headers == {"api-key": "brevo-key"}
    assert body == {
        "sender": {"name": "NxtStep", "email": "nxtstep.team@gmail.com"},
        "to": [{"email": "a@example.com"}],
        "subject": "Hi",
        "textContent": "Body",
        "headers": {"List-Unsubscribe": "<https://x>"},
    }


def test_resend_request(app, sent):
    app.config.update(MAIL_BACKEND="resend", RESEND_API_KEY="re_key")
    emails.send_email("a@example.com", "Hi", "Body")

    [(url, body, headers)] = sent
    assert url == "https://api.resend.com/emails"
    assert headers == {"Authorization": "Bearer re_key"}
    assert body == {
        "from": "NxtStep <nxtstep.team@gmail.com>",
        "to": ["a@example.com"],
        "subject": "Hi",
        "text": "Body",
    }
