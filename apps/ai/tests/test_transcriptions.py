from fastapi.testclient import TestClient

from tests.conftest import TOKEN, FakeProvider, ProviderTimeoutError

AUTH = {"X-Service-Token": TOKEN}
WEBM = b"\x1a\x45\xdf\xa3" + b"\x00" * 64
WAV = b"RIFF\x00\x00\x00\x00WAVE" + b"\x00" * 32


def post(client: TestClient, body: bytes, headers: dict[str, str] | None = None):  # type: ignore[no-untyped-def]
    return client.post(
        "/v1/transcriptions",
        content=body,
        headers={**AUTH, "Content-Type": "application/octet-stream", **(headers or {})},
    )


def test_returns_the_text_of_a_clip(client: TestClient, provider: FakeProvider) -> None:
    response = post(client, WEBM)
    assert response.status_code == 200
    assert response.json() == {"text": "Book John tomorrow at 3pm"}
    assert provider.audio == (WEBM, "audio/webm")


def test_reads_the_type_from_the_bytes_not_the_header(
    client: TestClient, provider: FakeProvider
) -> None:
    assert post(client, WAV, {"Content-Type": "audio/webm"}).status_code == 200
    assert provider.audio is not None and provider.audio[1] == "audio/wav"


def test_refuses_what_is_not_audio(client: TestClient, provider: FakeProvider) -> None:
    response = post(client, b"%PDF-1.7 not audio")
    assert response.status_code == 415
    assert response.json()["code"] == "AI_UNSUPPORTED_AUDIO"
    assert provider.audio is None


def test_refuses_a_clip_over_5_mb(client: TestClient) -> None:
    response = post(client, WEBM + b"\x00" * (5 * 1024 * 1024))
    assert response.status_code == 413


def test_needs_the_service_token(client: TestClient) -> None:
    response = client.post("/v1/transcriptions", content=WEBM)
    assert response.status_code == 401


def test_maps_a_provider_timeout(client: TestClient, provider: FakeProvider) -> None:
    provider.error = ProviderTimeoutError
    response = post(client, WEBM)
    assert response.status_code == 504
    assert response.json()["code"] == "AI_PROVIDER_TIMEOUT"


def test_other_routes_keep_the_small_body_limit(client: TestClient) -> None:
    response = client.post(
        "/v1/turns",
        content=b"x" * (300 * 1024),
        headers={**AUTH, "Content-Type": "application/json"},
    )
    assert response.status_code == 413
