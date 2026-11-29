"""GET /api/v1/health: a simple "is the API running?" check.

Hosting services (Render) and the frontend can call it. It also reports
whether the database answers, which helps when setting up a new PC.
"""

from datetime import UTC, datetime

import sqlalchemy as sa
from flask import current_app
from flask_smorest import Blueprint
from marshmallow import Schema, fields

from app.config import API_VERSION
from app.extensions import db

blp = Blueprint("health", __name__, url_prefix="/api/v1/health", description="API status")


class HealthSchema(Schema):
    status = fields.String(metadata={"example": "ok"})
    version = fields.String(metadata={"example": API_VERSION})
    database = fields.String(
        metadata={"description": "ok | error | not_configured", "example": "ok"}
    )
    time = fields.DateTime(metadata={"description": "Server time (UTC)"})


def database_status() -> str:
    if not current_app.config.get("DATABASE_CONFIGURED"):
        return "not_configured"
    try:
        db.session.execute(sa.text("SELECT 1"))
        return "ok"
    except Exception:
        current_app.logger.exception("Database health check failed")
        db.session.rollback()
        return "error"


@blp.route("")
@blp.response(200, HealthSchema)
def health():
    """Check that the API (and the database) is running"""
    return {
        "status": "ok",
        "version": API_VERSION,
        "database": database_status(),
        "time": datetime.now(UTC),
    }
