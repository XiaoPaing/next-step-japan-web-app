from app.config import API_VERSION


def test_health_returns_ok(client):
    res = client.get("/api/v1/health")

    assert res.status_code == 200
    body = res.get_json()
    assert body["status"] == "ok"
    assert body["version"] == API_VERSION
    assert "time" in body


def test_openapi_docs_are_served(client):
    res = client.get("/api/openapi.json")

    assert res.status_code == 200
    assert "/api/v1/health" in res.get_json()["paths"]


def test_swagger_ui_page(client):
    assert client.get("/api/docs").status_code == 200


def test_cors_allows_frontend_origin(client):
    res = client.get("/api/v1/health", headers={"Origin": "http://localhost:5173"})

    assert res.headers["Access-Control-Allow-Origin"] == "http://localhost:5173"
    assert res.headers["Access-Control-Allow-Credentials"] == "true"


def test_cors_blocks_other_origins(client):
    res = client.get("/api/v1/health", headers={"Origin": "https://evil.example"})

    assert "Access-Control-Allow-Origin" not in res.headers


def test_health_reports_database(client, db):
    assert client.get("/api/v1/health").get_json()["database"] == "ok"
