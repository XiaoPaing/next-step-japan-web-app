from app.pagination import PaginationArgs, page_response


def load(app, query: dict):
    with app.app_context():
        return PaginationArgs().load(query)


def test_defaults(app):
    assert load(app, {}) == {"page": 1, "per_page": 20}


def test_custom_values(app):
    assert load(app, {"page": "3", "per_page": "50"}) == {"page": 3, "per_page": 50}


def test_per_page_is_capped_at_100(app):
    assert load(app, {"per_page": "5000"})["per_page"] == 100


def test_page_response_shape():
    assert page_response(["a", "b"], total=12, page=2, per_page=2) == {
        "items": ["a", "b"],
        "total": 12,
        "page": 2,
        "per_page": 2,
    }
