"""The Flask app factory.

create_app() builds and returns a new app. Using a function (instead of one
global app) lets tests build a fresh app with test settings each time.

Run locally:   flask run          (settings come from .flaskenv and .env)
"""

import logging

from flask import Flask
from flask_cors import CORS
from werkzeug.middleware.proxy_fix import ProxyFix

from app import models  # noqa: F401  (registers every table with SQLAlchemy)
from app.api import register_blueprints
from app.auth import setup_jwt
from app.cli import register_cli
from app.config import get_config
from app.errors import NxtStepApi, register_error_handlers
from app.extensions import db, limiter, migrate

log = logging.getLogger(__name__)


def create_app(config_name: str | None = None) -> Flask:
    app = Flask(__name__)

    config = get_config(config_name)
    if hasattr(config, "check"):
        config.check()
    app.config.from_object(config)
    app.json.ensure_ascii = False  # keep 日本語 readable in JSON

    # Behind Vercel and Render, every request seems to come from their servers.
    # ProxyFix reads the visitor's real address from X-Forwarded-For, so rate
    # limits count each visitor separately. PROXY_COUNT = how many proxies we trust.
    if app.config["PROXY_COUNT"]:
        count = app.config["PROXY_COUNT"]
        app.wsgi_app = ProxyFix(app.wsgi_app, x_for=count, x_proto=1)

    # Allow the React site to call the API from the browser, with cookies.
    CORS(
        app,
        resources={r"/api/*": {"origins": app.config["FRONTEND_ORIGIN"]}},
        supports_credentials=True,
    )

    # Database. Without a DATABASE_URL the API still starts (health check, docs),
    # so a new member can check their setup step by step.
    if app.config.get("SQLALCHEMY_DATABASE_URI"):
        db.init_app(app)
        migrate.init_app(app, db)
        register_cli(app)
        app.config["DATABASE_CONFIGURED"] = True
    else:
        app.config["DATABASE_CONFIGURED"] = False
        log.warning("DATABASE_URL is not set: the database is not connected.")

    # Sign-in tokens and rate limits
    setup_jwt(app)
    limiter.init_app(app)

    api = NxtStepApi(app)
    app.extensions["nxtstep_api"] = api
    # Swagger: a "Authorize" button where you paste an access token.
    api.spec.components.security_scheme(
        "bearerAuth", {"type": "http", "scheme": "bearer", "bearerFormat": "JWT"}
    )
    register_error_handlers(app)
    register_blueprints(api)

    return app
