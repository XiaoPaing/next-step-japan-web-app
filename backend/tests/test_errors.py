"""Every error must use the shape {"error": {"code", "message"}}."""

import pytest
from flask_smorest import Blueprint

from app import create_app
from app.errors import APIError
from app.pagination import PaginationArgs, page_response


@pytest.fixture
def app_with_test_routes():
    """A fresh app with a few routes that exist only in tests, to trigger each kind of error."""
    app = create_app("testing")
    blp = Blueprint("test_only", __name__, url_prefix="/api/v1/_test")

    @blp.route("/api-error")
    def api_error():
        raise APIError(400, "compare_limit", "You can compare up to 3 items.")

    @blp.route("/crash")
    def crash():
        raise RuntimeError("secret internal detail")

    @blp.route("/paged")
    @blp.arguments(PaginationArgs, location="query")
    def paged(args):
        return page_response([], total=0, **args)

    app.extensions["nxtstep_api"].register_blueprint(blp)
    return app


@pytest.fixture
def test_client(app_with_test_routes):
    return app_with_test_routes.test_client()


def test_unknown_route_is_404(client):
    res = client.get("/api/v1/does-not-exist")

    assert res.status_code == 404
    assert res.get_json()["error"]["code"] == "not_found"
    assert res.get_json()["error"]["message"]


def test_wrong_method_is_405(client):
    res = client.post("/api/v1/health")

    assert res.status_code == 405
    assert res.get_json()["error"]["code"] == "method_not_allowed"


def test_api_error_uses_our_code(test_client):
    res = test_client.get("/api/v1/_test/api-error")

    assert res.status_code == 400
    assert res.get_json() == {
        "error": {"code": "compare_limit", "message": "You can compare up to 3 items."}
    }


def test_unexpected_error_hides_details(test_client):
    res = test_client.get("/api/v1/_test/crash")

    assert res.status_code == 500
    assert res.get_json()["error"]["code"] == "internal_error"
    assert "secret internal detail" not in res.get_data(as_text=True)


def test_validation_error_lists_fields(test_client):
    res = test_client.get("/api/v1/_test/paged?page=0")

    assert res.status_code == 422
    error = res.get_json()["error"]
    assert error["code"] == "validation_error"
    assert "page" in error["details"]["query"]
