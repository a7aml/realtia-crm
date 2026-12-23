"""One error shape for every response, as in the API (docs/errors.md)."""

import logging
from datetime import UTC, datetime
from enum import StrEnum

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.log_config import request_id_var

logger = logging.getLogger("errors")


class ErrorCode(StrEnum):
    VALIDATION_FAILED = "COMMON_VALIDATION_FAILED"
    UNAUTHORIZED = "COMMON_UNAUTHORIZED"
    NOT_FOUND = "COMMON_NOT_FOUND"
    PAYLOAD_TOO_LARGE = "COMMON_PAYLOAD_TOO_LARGE"
    HTTP_ERROR = "COMMON_HTTP_ERROR"
    INTERNAL_ERROR = "COMMON_INTERNAL_ERROR"
    PROVIDER_TIMEOUT = "AI_PROVIDER_TIMEOUT"
    PROVIDER_ERROR = "AI_PROVIDER_ERROR"
    INVALID_OUTPUT = "AI_INVALID_OUTPUT"
    UNSUPPORTED_AUDIO = "AI_UNSUPPORTED_AUDIO"


class AppError(Exception):
    def __init__(self, status_code: int, code: ErrorCode, message: str) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.code = code
        self.message = message


def error_response(
    status_code: int,
    code: ErrorCode,
    message: str,
    details: list[dict[str, str]] | None = None,
) -> JSONResponse:
    return JSONResponse(
        status_code=status_code,
        content={
            "statusCode": status_code,
            "code": code.value,
            "message": message,
            "requestId": request_id_var.get(),
            "timestamp": datetime.now(UTC).isoformat(),
            "details": details or [],
        },
    )


async def _app_error(_: Request, error: Exception) -> JSONResponse:
    assert isinstance(error, AppError)  # noqa: S101 (registered for AppError)
    return error_response(error.status_code, error.code, error.message)


async def _validation_error(_: Request, error: Exception) -> JSONResponse:
    assert isinstance(error, RequestValidationError)  # noqa: S101
    # Field and message only: never echo the input (it may hold personal data).
    details = [
        {
            "field": ".".join(str(part) for part in issue["loc"][1:]),
            "message": str(issue["msg"]),
        }
        for issue in error.errors()
    ]
    return error_response(
        400, ErrorCode.VALIDATION_FAILED, "Validation failed", details
    )


async def _http_error(_: Request, error: Exception) -> JSONResponse:
    assert isinstance(error, StarletteHTTPException)  # noqa: S101
    if error.status_code == 404:
        return error_response(404, ErrorCode.NOT_FOUND, "Not found")
    return error_response(error.status_code, ErrorCode.HTTP_ERROR, "Request failed")


async def _unexpected_error(_: Request, error: Exception) -> JSONResponse:
    logger.error("Unexpected error", exc_info=error)
    return error_response(500, ErrorCode.INTERNAL_ERROR, "Internal error")


def register_error_handlers(app: FastAPI) -> None:
    app.add_exception_handler(AppError, _app_error)
    app.add_exception_handler(RequestValidationError, _validation_error)
    app.add_exception_handler(StarletteHTTPException, _http_error)
    app.add_exception_handler(Exception, _unexpected_error)
