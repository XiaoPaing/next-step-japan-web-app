"""One error shape for the whole API (HLD §9):

    {"error": {"code": "not_found", "message": "School not found."}}

Validation errors also carry "details" with the message for each field:

    {"error": {"code": "validation_error", "message": "...",
               "details": {"query": {"page": ["Must be greater than or equal to 1."]}}}}

The frontend can then show any error the same way.
"""

import logging

from apispec.ext.marshmallow import MarshmallowPlugin
from apispec.ext.marshmallow import resolver as default_resolver
from flask import jsonify
from flask_smorest import Api
from werkzeug.exceptions import HTTPException

log = logging.getLogger(__name__)

# Short, stable codes the frontend can check. Anything else falls back to the
# HTTP name in snake_case (e.g. "Method Not Allowed" -> "method_not_allowed").
CODES = {
    400: "bad_request",
    401: "unauthorized",
    403: "forbidden",
    404: "not_found",
    409: "conflict",
    413: "file_too_large",
    422: "validation_error",
    429: "rate_limited",
    500: "internal_error",
}


class APIError(Exception):
    """Raise this in our own code for an expected error.

    Example:  raise APIError(400, "compare_limit", "You can compare up to 3 items.")
    """

    def __init__(self, status: int, code: str, message: str, details=None):
        super().__init__(message)
        self.status = status
        self.code = code
        self.message = message
        self.details = details


def error_response(status: int, code: str, message: str, details=None):
    body = {"code": code, "message": message}
    if details:
        body["details"] = details
    return jsonify({"error": body}), status


def schema_name(schema) -> str:
    """Names in the API docs. An edit schema (partial=True) gets "Update" added, so
    "create school" and "edit school" don't fight over the same name."""
    name = default_resolver(schema)
    return f"{name}Update" if getattr(schema, "partial", False) else name


class NxtStepApi(Api):
    """flask-smorest Api with our error shape instead of its default one."""

    def __init__(self, app=None, **kwargs):
        kwargs.setdefault(
            "spec_kwargs",
            {"marshmallow_plugin": MarshmallowPlugin(schema_name_resolver=schema_name)},
        )
        super().__init__(app, **kwargs)

    def handle_http_exception(self, error: HTTPException):
        status = error.code or 500
        code = CODES.get(status) or (error.name or "error").lower().replace(" ", "_")
        details = None
        # flask-smorest/webargs put field-level validation messages here.
        data = getattr(error, "data", None) or {}
        if "messages" in data:
            details = data["messages"]
        message = data.get("message") or error.description or error.name
        if status == 422:
            message = "Some fields are invalid."
        return error_response(status, code, message, details)


def register_error_handlers(app) -> None:
    @app.errorhandler(APIError)
    def _api_error(err: APIError):
        return error_response(err.status, err.code, err.message, err.details)

    @app.errorhandler(Exception)
    def _unexpected(err: Exception):
        # HTTP errors are handled by NxtStepApi; let them through.
        if isinstance(err, HTTPException):
            return app.extensions["nxtstep_api"].handle_http_exception(err)
        # Log the full traceback on the server, but never show it to users.
        log.exception("Unhandled error")
        return error_response(500, "internal_error", "Something went wrong on the server.")
