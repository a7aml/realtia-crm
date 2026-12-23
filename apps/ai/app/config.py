"""Typed settings: the only place that reads the environment.

The service refuses to start on missing or invalid settings (fail fast).
"""

import os
from enum import StrEnum
from functools import lru_cache

from pydantic import BaseModel, Field, ValidationError


class AppEnv(StrEnum):
    DEVELOPMENT = "development"
    TEST = "test"
    PRODUCTION = "production"


MIN_SERVICE_TOKEN_LENGTH = 32


class Settings(BaseModel, frozen=True):
    app_env: AppEnv
    app_version: str = Field(min_length=1, max_length=64)
    log_level: str = Field(pattern=r"^(DEBUG|INFO|WARNING|ERROR|CRITICAL)$")
    # Shared with the API only (ADR 0011); never logged.
    service_token: str = Field(min_length=MIN_SERVICE_TOKEN_LENGTH, repr=False)
    openai_api_key: str = Field(min_length=1, repr=False)
    openai_model: str = Field(min_length=1, max_length=100)
    openai_transcribe_model: str = Field(min_length=1, max_length=100)
    openai_timeout_seconds: float = Field(gt=0, le=60)


class SettingsError(RuntimeError):
    """Raised at startup when the environment is invalid."""


def load_settings(env: dict[str, str] | None = None) -> Settings:
    source = os.environ if env is None else env
    try:
        return Settings.model_validate(
            {
                "app_env": source.get("APP_ENV", ""),
                "app_version": source.get("APP_VERSION", "dev"),
                "log_level": source.get("LOG_LEVEL", "INFO").upper(),
                "service_token": source.get("AI_SERVICE_TOKEN", ""),
                "openai_api_key": source.get("OPENAI_API_KEY", ""),
                "openai_model": source.get("OPENAI_MODEL", ""),
                "openai_transcribe_model": source.get(
                    "OPENAI_TRANSCRIBE_MODEL", "gpt-4o-mini-transcribe"
                ),
                "openai_timeout_seconds": source.get("OPENAI_TIMEOUT_SECONDS", "25"),
            }
        )
    except ValidationError as error:
        # Names only: values may be secrets.
        fields = sorted({str(issue["loc"][0]) for issue in error.errors()})
        raise SettingsError(f"Invalid settings: {', '.join(fields)}") from None


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return load_settings()
