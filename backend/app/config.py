"""App settings, read from environment variables (the .env file locally).

Each environment (development, testing, production) is a class. create_app()
picks one by name. Secrets never live in code, only in environment variables.
"""

import os

from dotenv import load_dotenv

# Read .env into environment variables before the settings below use them.
# (The `flask` command does this too; this covers tests and servers.)
load_dotenv()

API_VERSION = "0.1.0"


def database_url(env_name: str) -> str | None:
    """Read a PostgreSQL link and make it work with SQLAlchemy + psycopg 3.

    Neon gives links like  postgresql://user:pass@host/db?sslmode=require
    SQLAlchemy needs        postgresql+psycopg://user:pass@host/db?sslmode=require
    so the start is fixed here and members can paste Neon's link as-is.
    """
    url = os.environ.get(env_name, "").strip()
    if not url:
        return None
    for prefix in ("postgres://", "postgresql://"):
        if url.startswith(prefix):
            return "postgresql+psycopg://" + url[len(prefix) :]
    return url


class BaseConfig:
    SECRET_KEY = os.environ.get("SECRET_KEY", "dev-only-secret")
    FRONTEND_ORIGIN = os.environ.get("FRONTEND_ORIGIN", "http://localhost:5173")

    # Database (Neon PostgreSQL)
    SQLALCHEMY_DATABASE_URI = database_url("DATABASE_URL")
    SQLALCHEMY_ENGINE_OPTIONS = {
        # Neon closes idle connections; check each one before use.
        "pool_pre_ping": True,
        "pool_recycle": 300,
    }

    # Keep Japanese characters readable in JSON responses.
    JSON_AS_ASCII = False

    # flask-smorest / OpenAPI docs: Swagger UI at /api/docs
    API_TITLE = "NxtStep API"
    API_VERSION = API_VERSION
    OPENAPI_VERSION = "3.0.3"
    OPENAPI_URL_PREFIX = "/api"
    OPENAPI_JSON_PATH = "openapi.json"
    OPENAPI_SWAGGER_UI_PATH = "/docs"
    OPENAPI_SWAGGER_UI_URL = "https://cdn.jsdelivr.net/npm/swagger-ui-dist/"

    # Lists: default and maximum items per page (HLD §9: 20 per page)
    DEFAULT_PER_PAGE = 20
    MAX_PER_PAGE = 100


class DevelopmentConfig(BaseConfig):
    ENV_NAME = "development"
    DEBUG = True


class TestingConfig(BaseConfig):
    ENV_NAME = "testing"
    TESTING = True
    SECRET_KEY = "test-secret"
    # A SEPARATE database: tests delete and recreate every table in it.
    SQLALCHEMY_DATABASE_URI = database_url("TEST_DATABASE_URL")


class ProductionConfig(BaseConfig):
    ENV_NAME = "production"
    DEBUG = False

    @classmethod
    def check(cls) -> None:
        """Refuse to start in production without real settings."""
        if cls.SECRET_KEY in ("", "dev-only-secret", "change-me"):
            raise RuntimeError("SECRET_KEY must be set to a real secret in production.")
        if not cls.SQLALCHEMY_DATABASE_URI:
            raise RuntimeError("DATABASE_URL must be set in production.")


CONFIGS = {
    "development": DevelopmentConfig,
    "testing": TestingConfig,
    "production": ProductionConfig,
}


def get_config(name: str | None):
    name = name or os.environ.get("APP_ENV", "development")
    try:
        return CONFIGS[name]
    except KeyError:
        raise RuntimeError(f"Unknown APP_ENV '{name}'. Use one of: {', '.join(CONFIGS)}") from None
