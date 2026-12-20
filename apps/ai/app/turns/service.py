"""One turn: ask the model, then check what it proposes.

The model's output is untrusted (security rules §17): a call is returned only
if it names a tool from the request and its arguments are a JSON object. The
API still validates every argument and checks access before running anything.
"""

import json
import logging

from app.errors import AppError, ErrorCode
from app.providers.base import (
    LlmProvider,
    ModelOutput,
    ProviderTimeoutError,
    ProviderUnavailableError,
    RawToolCall,
)
from app.turns.prompts import instructions_for
from app.turns.schemas import (
    MAX_CALLS_PER_TURN,
    MAX_TEXT,
    ReplyResult,
    ToolCall,
    ToolCallsResult,
    TurnRequest,
    TurnResult,
)

logger = logging.getLogger("TurnService")


def _invalid_output(reason: str) -> AppError:
    logger.warning("Model output refused", extra={"fields": {"reason": reason}})
    return AppError(502, ErrorCode.INVALID_OUTPUT, "The model answered badly")


def _checked_call(raw: RawToolCall, allowed: set[str]) -> ToolCall:
    if raw.name not in allowed:
        raise _invalid_output("unknown_tool")
    try:
        arguments = json.loads(raw.arguments_json)
    except json.JSONDecodeError:
        raise _invalid_output("arguments_not_json") from None
    if not isinstance(arguments, dict):
        raise _invalid_output("arguments_not_object")
    return ToolCall(id=raw.id, name=raw.name, arguments=arguments)


def _checked_result(output: ModelOutput, allowed: set[str]) -> TurnResult:
    if output.calls:
        if len(output.calls) > MAX_CALLS_PER_TURN:
            raise _invalid_output("too_many_calls")
        calls = [_checked_call(raw, allowed) for raw in output.calls]
        return ToolCallsResult(calls=calls)
    text = output.text.strip()
    if not text:
        raise _invalid_output("empty_reply")
    return ReplyResult(text=text[:MAX_TEXT])


class TurnService:
    def __init__(self, provider: LlmProvider) -> None:
        self._provider = provider

    async def run(self, request: TurnRequest) -> TurnResult:
        try:
            output = await self._provider.complete(
                instructions_for(request.context), request.messages, request.tools
            )
        except ProviderTimeoutError:
            raise AppError(
                504, ErrorCode.PROVIDER_TIMEOUT, "The model did not answer in time"
            ) from None
        except ProviderUnavailableError:
            raise AppError(
                502, ErrorCode.PROVIDER_ERROR, "The model is unavailable"
            ) from None
        result = _checked_result(output, {tool.name for tool in request.tools})
        logger.info(
            "Turn completed",
            extra={
                "fields": {
                    "result": result.type,
                    "tool": result.calls[0].name
                    if isinstance(result, ToolCallsResult)
                    else None,
                }
            },
        )
        return result
