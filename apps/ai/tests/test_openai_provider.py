import asyncio
import json
from types import SimpleNamespace
from typing import Any

import httpx2 as httpx
import openai
import pytest

from app.providers.base import ProviderTimeoutError, ProviderUnavailableError
from app.providers.openai_provider import OpenAiProvider, to_input_items
from app.turns.schemas import (
    AssistantMessage,
    ToolCall,
    ToolResultMessage,
    ToolSpec,
    UserMessage,
)

TOOL = ToolSpec(name="get_my_day", description="Today", parameters={"type": "object"})


class FakeResponses:
    def __init__(self, result: Any = None, error: Exception | None = None) -> None:
        self.result = result
        self.error = error
        self.request: dict[str, Any] = {}

    async def create(self, **request: Any) -> Any:
        self.request = request
        if self.error:
            raise self.error
        return self.result


def provider_with(responses: FakeResponses) -> OpenAiProvider:
    return OpenAiProvider(SimpleNamespace(responses=responses), "test-model")


def run(provider: OpenAiProvider) -> Any:
    return asyncio.run(
        provider.complete("rules", [UserMessage(role="user", content="hi")], [TOOL])
    )


def test_maps_the_conversation_to_input_items() -> None:
    items = to_input_items(
        [
            UserMessage(role="user", content="Book it"),
            AssistantMessage(
                role="assistant",
                tool_calls=[ToolCall(id="c1", name="get_my_day", arguments={"a": 1})],
            ),
            ToolResultMessage(role="tool", tool_call_id="c1", content='{"ok":true}'),
        ]
    )
    assert items == [
        {"role": "user", "content": "Book it"},
        {
            "type": "function_call",
            "call_id": "c1",
            "name": "get_my_day",
            "arguments": json.dumps({"a": 1}),
        },
        {"type": "function_call_output", "call_id": "c1", "output": '{"ok":true}'},
    ]


def text_item(text: str) -> SimpleNamespace:
    part = SimpleNamespace(type="output_text", text=text)
    return SimpleNamespace(type="message", content=[part])


def test_sends_strict_tools_one_call_at_a_time_and_stores_nothing() -> None:
    responses = FakeResponses(SimpleNamespace(output=[text_item("Hi")]))
    output = run(provider_with(responses))
    assert output.text == "Hi"
    assert responses.request["store"] is False
    assert responses.request["parallel_tool_calls"] is False
    assert responses.request["tools"][0]["strict"] is True
    assert responses.request["instructions"] == "rules"


def test_reads_function_calls() -> None:
    call = SimpleNamespace(
        type="function_call", call_id="c1", name="get_my_day", arguments="{}"
    )
    message = SimpleNamespace(type="message", content=[])
    responses = FakeResponses(SimpleNamespace(output=[message, call]))
    output = run(provider_with(responses))
    assert [(c.id, c.name, c.arguments_json) for c in output.calls] == [
        ("c1", "get_my_day", "{}")
    ]


def test_keeps_separate_text_items_as_paragraphs() -> None:
    output = SimpleNamespace(output=[text_item("Done. "), text_item(" Anything else?")])
    assert run(provider_with(FakeResponses(output))).text == "Done.\n\nAnything else?"


REQUEST = httpx.Request("POST", "https://api.openai.com/v1/responses")


@pytest.mark.parametrize(
    ("error", "expected"),
    [
        (openai.APITimeoutError(request=REQUEST), ProviderTimeoutError),
        (
            openai.RateLimitError(
                "slow down", response=httpx.Response(429, request=REQUEST), body=None
            ),
            ProviderUnavailableError,
        ),
    ],
)
def test_maps_provider_errors(error: Exception, expected: type[Exception]) -> None:
    with pytest.raises(expected):
        run(provider_with(FakeResponses(error=error)))
