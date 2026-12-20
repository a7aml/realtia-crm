"""The internal AI service (ADR 0011). Run: `uvicorn app.main:app`."""

from fastapi import FastAPI

from app.config import AppEnv, Settings, get_settings
from app.errors import register_error_handlers
from app.log_config import configure_logging
from app.middleware import register_middleware
from app.providers.base import LlmProvider
from app.providers.openai_provider import OpenAiProvider
from app.turns.router import router as turns_router
from app.turns.service import TurnService


def create_app(settings: Settings, provider: LlmProvider) -> FastAPI:
    configure_logging(settings)
    # The API documents this contract; the schema is only served locally.
    is_dev = settings.app_env is AppEnv.DEVELOPMENT
    app = FastAPI(
        title="Realtia AI",
        openapi_url="/openapi.json" if is_dev else None,
        docs_url="/docs" if is_dev else None,
        redoc_url=None,
    )
    app.state.settings = settings
    app.state.turn_service = TurnService(provider)
    register_middleware(app)
    register_error_handlers(app)

    @app.get("/health")
    def health() -> dict[str, str]:
        return {"status": "ok"}

    app.include_router(turns_router)
    return app


def build_app() -> FastAPI:
    settings = get_settings()
    provider = OpenAiProvider.create(
        settings.openai_api_key,
        settings.openai_model,
        settings.openai_timeout_seconds,
    )
    return create_app(settings, provider)
