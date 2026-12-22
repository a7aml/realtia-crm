"""OpenAI adapter, on the Responses API with strict function tools."""

import json
import logging
from typing import Any, Protocol

import openai

from app.providers.base import (
    ModelOutput,
    ProviderTimeoutError,
    ProviderUnavailableError,
    RawToolCall,
)
from app.turns.schemas import (
    AssistantMessage,
    Message,
    ToolResultMessage,
    ToolSpec,
    UserMessage,
)

logger = logging.getLogger("OpenAiProvider")


class ResponsesClient(Protocol):
    """The part of `openai.AsyncOpenAI` this adapter uses."""

    @property
    def responses(self) -> Any: ...


def to_input_items(messages: list[Message]) -> list[dict[str, Any]]:
    items: list[dict[str, Any]] = []
    for message in messages:
        if isinstance(message, UserMessage):
            items.append({"role": "user", "content": message.content})
        elif isinstance(message, AssistantMessage):
            if message.content:
                items.append({"role": "assistant", "content": message.content})
            items.extend(
                {
                    "type": "function_call",
                    "call_id": call.id,
                    "name": call.name,
                    "arguments": json.dumps(call.arguments),
                }
                for call in message.tool_calls
            )
        elif isinstance(message, ToolResultMessage):
            items.append(
                {
                    "type": "function_call_output",
                    "call_id": message.tool_call_id,
                    "output": message.content,
                }
            )
    return items


def to_tools(tools: list[ToolSpec]) -> list[dict[str, Any]]:
    return [
        {
            "type": "function",
            "name": tool.name,
            "description": tool.description,
            "parameters": tool.parameters,
            # The model must follow the schema exactly.
            "strict": True,
        }
        for tool in tools
    ]


def to_output(response: Any) -> ModelOutput:
    calls = [
        RawToolCall(id=item.call_id, name=item.name, arguments_json=item.arguments)
        for item in response.output
        if getattr(item, "type", None) == "function_call"
    ]
    # Each message item is a paragraph. The SDK's output_text joins them with
    # nothing in between ("titled?What title").
    texts = [
        part.text
        for item in response.output
        if getattr(item, "type", None) == "message"
        for part in getattr(item, "content", [])
        if getattr(part, "type", None) == "output_text" and part.text.strip()
    ]
    return ModelOutput(text="\n\n".join(text.strip() for text in texts), calls=calls)


class OpenAiProvider:
    def __init__(self, client: ResponsesClient, model: str) -> None:
        self._client = client
        self._model = model

    @classmethod
    def create(
        cls, api_key: str, model: str, timeout_seconds: float
    ) -> "OpenAiProvider":
        # A turn has no side effects here, so a retry is safe.
        client = openai.AsyncOpenAI(
            api_key=api_key, timeout=timeout_seconds, max_retries=1
        )
        return cls(client, model)

    async def complete(
        self, instructions: str, messages: list[Message], tools: list[ToolSpec]
    ) -> ModelOutput:
        request: dict[str, Any] = {
            "model": self._model,
            "instructions": instructions,
            "input": to_input_items(messages),
            # Nothing is kept by the provider for later (ai-assistant.md §7).
            "store": False,
        }
        if tools:
            request["tools"] = to_tools(tools)
            request["parallel_tool_calls"] = False
        try:
            response = await self._client.responses.create(**request)
        except openai.APITimeoutError as error:
            raise ProviderTimeoutError from error
        except openai.APIError as error:
            logger.warning(
                "Provider call failed",
                extra={"fields": {"status": getattr(error, "status_code", None)}},
            )
            raise ProviderUnavailableError from error
        return to_output(response)
