"""Structured JSON logs (maintainability rules §1).

Every line carries the service, env, version and the request id. Message
text is constant; variable data goes in `extra={"fields": {...}}`.
Conversation text, tool arguments and secrets are never logged.
"""

import json
import logging
from contextvars import ContextVar
from datetime import UTC, datetime

from app.config import Settings

request_id_var: ContextVar[str | None] = ContextVar("request_id", default=None)

SERVICE_NAME = "ai"


class JsonFormatter(logging.Formatter):
    def __init__(self, settings: Settings) -> None:
        super().__init__()
        self._env = settings.app_env.value
        self._version = settings.app_version

    def format(self, record: logging.LogRecord) -> str:
        line: dict[str, object] = {
            "timestamp": datetime.fromtimestamp(record.created, UTC).isoformat(),
            "level": record.levelname.lower(),
            "service": SERVICE_NAME,
            "env": self._env,
            "version": self._version,
            "requestId": request_id_var.get(),
            "context": record.name,
            "msg": record.getMessage(),
        }
        fields = getattr(record, "fields", None)
        if isinstance(fields, dict):
            line.update(fields)
        if record.exc_info:
            line["err"] = self.formatException(record.exc_info)
        return json.dumps(line, default=str)


def configure_logging(settings: Settings) -> None:
    handler = logging.StreamHandler()
    handler.setFormatter(JsonFormatter(settings))
    root = logging.getLogger()
    root.handlers = [handler]
    root.setLevel(settings.log_level)
    # The request middleware logs each request once; uvicorn's own access
    # log would duplicate it without the request id.
    logging.getLogger("uvicorn.access").disabled = True
