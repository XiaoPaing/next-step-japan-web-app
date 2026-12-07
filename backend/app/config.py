"""App settings, read from environment variables (the .env file locally).

Each environment (development, testing, production) is a class. create_app()
picks one by name. Secrets never live in code, only in environment variables.
"""

import os
from datetime import timedelta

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
    # Signs sign-in tokens and email links. Production needs a long random one (32+ chars).
    SECRET_KEY = os.environ.get("SECRET_KEY") or "dev-only-secret-not-for-production-use-0000"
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

    # ---------- Sign-in (HLD F1, §10) ----------
    # Access token: short-lived, sent by the frontend in the "Authorization" header.
    JWT_ACCESS_TOKEN_EXPIRES = timedelta(minutes=15)
    # Refresh token: lives in an HttpOnly cookie that JavaScript cannot read.
    JWT_REFRESH_TOKEN_EXPIRES = timedelta(days=7)
    JWT_TOKEN_LOCATION = ["headers", "cookies"]
    JWT_SESSION_COOKIE = False  # keep the cookie after the browser closes (7 days)
    JWT_REFRESH_COOKIE_PATH = "/api/v1/auth"  # only sent to the auth endpoints
    JWT_COOKIE_SAMESITE = "Lax"
    JWT_COOKIE_SECURE = os.environ.get("COOKIE_SECURE", "false").lower() == "true"
    # CSRF protection for the cookie: refresh/logout must also send the X-CSRF-TOKEN header.
    JWT_COOKIE_CSRF_PROTECT = True

    # Links in emails (verify email, reset password) point to the website.
    EMAIL_VERIFY_MAX_AGE = timedelta(days=3)
    PASSWORD_RESET_MAX_AGE = timedelta(hours=1)
    # "console" prints emails in the terminal; "brevo" or "resend" really send them.
    MAIL_BACKEND = os.environ.get("MAIL_BACKEND", "console")
    MAIL_FROM = os.environ.get("MAIL_FROM", "NxtStep <no-reply@nxtstep.local>")
    BREVO_API_KEY = os.environ.get("BREVO_API_KEY", "")
    RESEND_API_KEY = os.environ.get("RESEND_API_KEY", "")

    # Daily jobs (reminder emails): the scheduler must send this in the X-Job-Secret
    # header. Empty = the job address is switched off.
    JOB_SECRET = os.environ.get("JOB_SECRET", "")

    # Daily hot topics (step 3.3). AI_PROVIDER: "none" (admins write topics by hand),
    # "gemini" (this server calls Google Gemini's free tier; needs GEMINI_API_KEY) or
    # "github" (GitHub Actions calls Gemini; the key is a GitHub secret). Render must
    # use "github": Google refuses free calls from its location.
    AI_PROVIDER = os.environ.get("AI_PROVIDER", "none")
    GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY", "").strip()  # pasted spaces break it
    # Not "-lite": in tests it garbled Japanese characters. 1 call a day fits the free limit.
    GEMINI_MODEL = os.environ.get("GEMINI_MODEL", "gemini-3.5-flash").strip()
    # Where admins start the AI by hand when AI_PROVIDER=github (Run workflow page).
    AI_WORKFLOW_URL = os.environ.get(
        "AI_WORKFLOW_URL",
        "https://github.com/XiaoPaing/next-step-japan-web-app/actions/workflows/hot-topics.yml",
    )
    # News feeds (RSS) to pick topics from, separated by spaces. Only use sources
    # whose terms allow editing and reuse (see docs/DEPLOY.md part 9).
    # Default: Yahoo!ニュース topic feeds from 7 fields. We use only headlines and
    # links (never article text), credit Yahoo!ニュース, and the AI writes its own
    # summary. Educational project: the team accepted Yahoo's RSS terms risk.
    HOT_TOPIC_FEEDS = os.environ.get(
        "HOT_TOPIC_FEEDS",
        " ".join(
            f"https://news.yahoo.co.jp/rss/topics/{field}.xml"
            for field in (
                "domestic",
                "world",
                "business",
                "entertainment",
                "sports",
                "it",
                "science",
            )
        ),
    ).split()

    # Uploads (CSV import): at most 5 MB per request (HLD §10).
    MAX_CONTENT_LENGTH = 5 * 1024 * 1024 + 64 * 1024  # + room for the form fields

    # Rate limits (Flask-Limiter). Counts are kept in memory (one server process).
    RATELIMIT_STORAGE_URI = "memory://"
    RATELIMIT_HEADERS_ENABLED = True

    # Proxies in front of the API (production: Vercel + Render = 2). 0 = none (locally).
    PROXY_COUNT = int(os.environ.get("PROXY_COUNT", "0"))


class DevelopmentConfig(BaseConfig):
    ENV_NAME = "development"
    DEBUG = True


class TestingConfig(BaseConfig):
    ENV_NAME = "testing"
    TESTING = True
    SECRET_KEY = "test-secret-for-automatic-tests-only-0000"
    # A SEPARATE database: tests delete and recreate every table in it.
    SQLALCHEMY_DATABASE_URI = database_url("TEST_DATABASE_URL")
    # Emails are collected in a list that tests can read, instead of printed.
    MAIL_BACKEND = "memory"
    AI_PROVIDER = "none"  # tests switch it on themselves, with a pretend AI


class ProductionConfig(BaseConfig):
    ENV_NAME = "production"
    DEBUG = False
    JWT_COOKIE_SECURE = True  # cookies only over HTTPS

    @classmethod
    def check(cls) -> None:
        """Refuse to start in production without real settings."""
        if "dev-only" in cls.SECRET_KEY or cls.SECRET_KEY == "change-me":
            raise RuntimeError("SECRET_KEY must be set to a real secret in production.")
        if len(cls.SECRET_KEY) < 32:
            raise RuntimeError("SECRET_KEY must be at least 32 characters in production.")
        if not cls.SQLALCHEMY_DATABASE_URI:
            raise RuntimeError("DATABASE_URL must be set in production.")
        if not cls.FRONTEND_ORIGIN.startswith("https://"):
            raise RuntimeError("FRONTEND_ORIGIN must be the https:// address of the website.")
        for backend, key in [("brevo", cls.BREVO_API_KEY), ("resend", cls.RESEND_API_KEY)]:
            if cls.MAIL_BACKEND == backend and not key:
                raise RuntimeError(
                    f"{backend.upper()}_API_KEY must be set for MAIL_BACKEND={backend}."
                )
        if cls.JOB_SECRET and len(cls.JOB_SECRET) < 32:
            raise RuntimeError("JOB_SECRET must be at least 32 characters.")
        if cls.AI_PROVIDER not in ("none", "gemini", "github"):
            raise RuntimeError('AI_PROVIDER must be "none", "gemini" or "github".')
        if cls.AI_PROVIDER == "gemini" and not cls.GEMINI_API_KEY:
            raise RuntimeError("GEMINI_API_KEY must be set for AI_PROVIDER=gemini.")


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
