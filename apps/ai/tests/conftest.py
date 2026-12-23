from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient

from app.config import Settings, load_settings
from app.main import create_app
from app.providers.base import (
    ModelOutput,
    ProviderTimeoutError,
    ProviderUnavailableError,
)
from app.turns.schemas import Message, ToolSpec

TOKEN = "t" * 40


class FakeProvider:
    """Answers with a set output, or fails, and remembers what it was sent."""

    def __init__(self) -> None:
        self.output = ModelOutput(text="Hello", calls=[])
        self.error: type[Exception] | None = None
        self.instructions = ""
        self.messages: list[Message] = []
        self.transcript = "Book John tomorrow at 3pm"
        self.audio: tuple[bytes, str] | None = None

    async def transcribe(self, audio: bytes, mime_type: str) -> str:
        self.audio = (audio, mime_type)
        if self.error:
            raise self.error
        return self.transcript

    async def complete(
        self, instructions: str, messages: list[Message], tools: list[ToolSpec]
    ) -> ModelOutput:
        self.instructions = instructions
        self.messages = messages
        if self.error:
            raise self.error
        return self.output


def test_settings() -> Settings:
    return load_settings(
        {
            "APP_ENV": "test",
            "AI_SERVICE_TOKEN": TOKEN,
            "OPENAI_API_KEY": "sk-test",
            "OPENAI_MODEL": "test-model",
        }
    )


@pytest.fixture
def provider() -> FakeProvider:
    return FakeProvider()


@pytest.fixture
def client(provider: FakeProvider) -> Iterator[TestClient]:
    with TestClient(create_app(test_settings(), provider, provider)) as test_client:
        yield test_client


__all__ = ["TOKEN", "FakeProvider", "ProviderTimeoutError", "ProviderUnavailableError"]
