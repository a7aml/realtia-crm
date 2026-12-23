"""POST /v1/transcriptions: one voice clip in, its text out (ADR 0011).

The clip is held in memory for this request only; it is never written to
disk or logged.
"""

from typing import Annotated

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel

from app.errors import AppError, ErrorCode
from app.middleware import MAX_AUDIO_BYTES
from app.providers.base import (
    ProviderTimeoutError,
    ProviderUnavailableError,
    SpeechProvider,
)
from app.security import require_service_token

router = APIRouter(prefix="/v1", dependencies=[Depends(require_service_token)])

MAX_TEXT = 2000


class TranscriptionResult(BaseModel):
    text: str


def audio_type(clip: bytes) -> str | None:
    """The real container, from the first bytes; the header is not trusted."""
    if clip.startswith(b"\x1a\x45\xdf\xa3"):
        return "audio/webm"
    if clip.startswith(b"OggS"):
        return "audio/ogg"
    if len(clip) > 12 and clip[4:8] == b"ftyp":
        return "audio/mp4"
    if clip.startswith(b"RIFF") and clip[8:12] == b"WAVE":
        return "audio/wav"
    return None


def get_speech(request: Request) -> SpeechProvider:
    speech: SpeechProvider = request.app.state.speech
    return speech


@router.post("/transcriptions")
async def create_transcription(
    request: Request, speech: Annotated[SpeechProvider, Depends(get_speech)]
) -> TranscriptionResult:
    clip = await request.body()
    if len(clip) > MAX_AUDIO_BYTES:
        raise AppError(413, ErrorCode.PAYLOAD_TOO_LARGE, "Body too large")
    mime_type = audio_type(clip)
    if mime_type is None:
        raise AppError(
            415, ErrorCode.UNSUPPORTED_AUDIO, "Send webm, ogg, mp4 or wav audio"
        )
    try:
        text = await speech.transcribe(clip, mime_type)
    except ProviderTimeoutError:
        raise AppError(
            504, ErrorCode.PROVIDER_TIMEOUT, "The model did not answer in time"
        ) from None
    except ProviderUnavailableError:
        raise AppError(
            502, ErrorCode.PROVIDER_ERROR, "The model is unavailable"
        ) from None
    return TranscriptionResult(text=text[:MAX_TEXT])
