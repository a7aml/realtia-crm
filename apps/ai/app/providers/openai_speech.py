"""OpenAI speech-to-text adapter (ai-assistant.md §5: voice input only)."""

import logging
from typing import Any, Protocol

import openai

from app.providers.base import ProviderTimeoutError, ProviderUnavailableError

logger = logging.getLogger("OpenAiSpeech")

# The file name only tells OpenAI the container; nothing is stored.
_FILE_NAMES = {
    "audio/webm": "clip.webm",
    "audio/ogg": "clip.ogg",
    "audio/mp4": "clip.mp4",
    "audio/wav": "clip.wav",
}


class TranscriptionsClient(Protocol):
    """The part of `openai.AsyncOpenAI` this adapter uses."""

    @property
    def audio(self) -> Any: ...


class OpenAiSpeech:
    def __init__(self, client: TranscriptionsClient, model: str) -> None:
        self._client = client
        self._model = model

    @classmethod
    def create(cls, api_key: str, model: str, timeout_seconds: float) -> "OpenAiSpeech":
        client = openai.AsyncOpenAI(
            api_key=api_key, timeout=timeout_seconds, max_retries=1
        )
        return cls(client, model)

    async def transcribe(self, audio: bytes, mime_type: str) -> str:
        name = _FILE_NAMES.get(mime_type, "clip.webm")
        try:
            result = await self._client.audio.transcriptions.create(
                model=self._model,
                file=(name, audio, mime_type),
                response_format="text",
            )
        except openai.APITimeoutError as error:
            raise ProviderTimeoutError from error
        except openai.APIError as error:
            logger.warning(
                "Provider call failed",
                extra={"fields": {"status": getattr(error, "status_code", None)}},
            )
            raise ProviderUnavailableError from error
        text = result if isinstance(result, str) else getattr(result, "text", "")
        return str(text).strip()
