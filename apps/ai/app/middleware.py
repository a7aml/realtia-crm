"""Request id, body size limit and one log line per request."""

import logging
import re
import time
import uuid
from collections.abc import Awaitable, Callable

from fastapi import FastAPI, Request, Response

from app.errors import ErrorCode, error_response
from app.log_config import request_id_var

logger = logging.getLogger("http")

# The API sends its own request id so one id follows a turn end to end.
REQUEST_ID_HEADER = "X-Request-Id"
VALID_REQUEST_ID = re.compile(r"^[A-Za-z0-9-]{1,64}$")
MAX_BODY_BYTES = 256 * 1024

CallNext = Callable[[Request], Awaitable[Response]]


def _request_id(request: Request) -> str:
    incoming = request.headers.get(REQUEST_ID_HEADER, "")
    return incoming if VALID_REQUEST_ID.match(incoming) else str(uuid.uuid4())


def _too_large(request: Request) -> bool:
    length = request.headers.get("content-length")
    return length is not None and (not length.isdigit() or int(length) > MAX_BODY_BYTES)


async def request_context(request: Request, call_next: CallNext) -> Response:
    token = request_id_var.set(_request_id(request))
    started = time.perf_counter()
    try:
        if _too_large(request):
            response: Response = error_response(
                413, ErrorCode.PAYLOAD_TOO_LARGE, "Body too large"
            )
        else:
            response = await call_next(request)
        response.headers[REQUEST_ID_HEADER] = request_id_var.get() or ""
        logger.info(
            "Request completed",
            extra={
                "fields": {
                    "method": request.method,
                    "route": request.url.path,
                    "status": response.status_code,
                    "durationMs": round((time.perf_counter() - started) * 1000),
                }
            },
        )
        return response
    finally:
        request_id_var.reset(token)


def register_middleware(app: FastAPI) -> None:
    app.middleware("http")(request_context)
