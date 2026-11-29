"""GET /api/v1/health: a simple "is the API running?" check.

Hosting services (Render) and the frontend can call it. From step 0.3 it will
also report whether the database is reachable.
"""

from datetime import UTC, datetime

from flask_smorest import Blueprint
from marshmallow import Schema, fields

from app.config import API_VERSION

blp = Blueprint("health", __name__, url_prefix="/api/v1/health", description="API status")


class HealthSchema(Schema):
    status = fields.String(metadata={"example": "ok"})
    version = fields.String(metadata={"example": API_VERSION})
    time = fields.DateTime(metadata={"description": "Server time (UTC)"})


@blp.route("")
@blp.response(200, HealthSchema)
def health():
    """Check that the API is running"""
    return {"status": "ok", "version": API_VERSION, "time": datetime.now(UTC)}
