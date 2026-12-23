"""The model provider interface (Adapter pattern, ADR 0011).

Swapping providers means adding an adapter; the turn logic does not change.
"""

from dataclasses import dataclass
from typing import Protocol

from app.turns.schemas import Message, ToolSpec


@dataclass(frozen=True)
class RawToolCall:
    """A call as the model wrote it; the arguments are not checked yet."""

    id: str
    name: str
    arguments_json: str


@dataclass(frozen=True)
class ModelOutput:
    text: str
    calls: list[RawToolCall]


class ProviderTimeoutError(Exception):
    """The provider did not answer in time."""


class ProviderUnavailableError(Exception):
    """The provider refused or failed the request."""


class SpeechProvider(Protocol):
    async def transcribe(self, audio: bytes, mime_type: str) -> str: ...


class LlmProvider(Protocol):
    async def complete(
        self, instructions: str, messages: list[Message], tools: list[ToolSpec]
    ) -> ModelOutput: ...
