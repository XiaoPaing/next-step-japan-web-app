"""The Flask app factory.

create_app() builds and returns a new app. Using a function (instead of one
global app) lets tests build a fresh app with test settings each time.

Run locally:   flask run          (settings come from .flaskenv and .env)
"""

from flask import Flask
from flask_cors import CORS

from app.api import register_blueprints
from app.config import get_config
from app.errors import NxtStepApi, register_error_handlers


def create_app(config_name: str | None = None) -> Flask:
    app = Flask(__name__)

    config = get_config(config_name)
    if hasattr(config, "check"):
        config.check()
    app.config.from_object(config)
    app.json.ensure_ascii = False  # keep 日本語 readable in JSON

    # Allow the React site to call the API from the browser, with cookies.
    CORS(
        app,
        resources={r"/api/*": {"origins": app.config["FRONTEND_ORIGIN"]}},
        supports_credentials=True,
    )

    api = NxtStepApi(app)
    app.extensions["nxtstep_api"] = api
    register_error_handlers(app)
    register_blueprints(api)

    return app
