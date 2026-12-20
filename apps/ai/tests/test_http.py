from fastapi.testclient import TestClient

from tests.conftest import TOKEN
from tests.turn_bodies import turn_body


def test_health_needs_no_token(client: TestClient) -> None:
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_turns_refuse_a_missing_or_wrong_token(client: TestClient) -> None:
    for headers in ({}, {"X-Service-Token": "wrong"}, {"X-Service-Token": TOKEN + "x"}):
        response = client.post("/v1/turns", json=turn_body(), headers=headers)
        assert response.status_code == 401
        assert response.json()["code"] == "COMMON_UNAUTHORIZED"


def test_keeps_a_valid_request_id_and_replaces_a_bad_one(client: TestClient) -> None:
    kept = client.get("/health", headers={"X-Request-Id": "req-123"})
    assert kept.headers["X-Request-Id"] == "req-123"
    replaced = client.get("/health", headers={"X-Request-Id": "bad id\n"})
    assert replaced.headers["X-Request-Id"] != "bad id\n"


def test_errors_have_the_api_shape(client: TestClient) -> None:
    response = client.get("/nowhere", headers={"X-Request-Id": "req-9"})
    body = response.json()
    assert response.status_code == 404
    assert body["code"] == "COMMON_NOT_FOUND"
    assert body["requestId"] == "req-9"
    assert set(body) == {
        "statusCode",
        "code",
        "message",
        "requestId",
        "timestamp",
        "details",
    }


def test_refuses_a_body_over_the_limit(client: TestClient) -> None:
    response = client.post(
        "/v1/turns",
        content=b"x" * (256 * 1024 + 1),
        headers={"X-Service-Token": TOKEN, "Content-Type": "application/json"},
    )
    assert response.status_code == 413
    assert response.json()["code"] == "COMMON_PAYLOAD_TOO_LARGE"


def test_api_docs_are_not_served_outside_development(client: TestClient) -> None:
    assert client.get("/openapi.json").status_code == 404
    assert client.get("/docs").status_code == 404
