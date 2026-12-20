"""Service-to-service auth: only the API may call this service (ADR 0011)."""

import hmac
from typing import Annotated

from fastapi import Header, Request

from app.config import Settings
from app.errors import AppError, ErrorCode

SERVICE_TOKEN_HEADER = "X-Service-Token"  # noqa: S105 (a header name)


def require_service_token(
    request: Request,
    token: Annotated[str | None, Header(alias=SERVICE_TOKEN_HEADER)] = None,
) -> None:
    settings = request.app.state.settings
    assert isinstance(settings, Settings)  # noqa: S101 (set in create_app)
    # Constant-time comparison, so timing reveals nothing about the token.
    if token is None or not hmac.compare_digest(
        token.encode(), settings.service_token.encode()
    ):
        raise AppError(401, ErrorCode.UNAUTHORIZED, "Unauthorized")
