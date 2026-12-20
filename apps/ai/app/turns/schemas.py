"""The turn contract between the API and this service (ADR 0011).

The API sends the conversation so far, the tools the agent may use and the
current time; this service answers with reply text or proposed tool calls.
It never runs a tool.
"""

from datetime import datetime
from typing import Annotated, Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

MAX_MESSAGES = 60
MAX_TOOLS = 20
# ai-assistant.md §3: one action at a time.
MAX_CALLS_PER_TURN = 1
MAX_TEXT = 4_000
MAX_TOOL_RESULT = 20_000

ToolName = Annotated[str, Field(pattern=r"^[a-z][a-z0-9_]{0,63}$")]
CallId = Annotated[str, Field(min_length=1, max_length=100)]


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)


class ToolCall(Strict):
    id: CallId
    name: ToolName
    arguments: dict[str, Any]


class UserMessage(Strict):
    role: Literal["user"]
    content: str = Field(min_length=1, max_length=MAX_TEXT)


class AssistantMessage(Strict):
    role: Literal["assistant"]
    content: str | None = Field(default=None, max_length=MAX_TEXT)
    tool_calls: list[ToolCall] = Field(default=[], max_length=MAX_CALLS_PER_TURN)


class ToolResultMessage(Strict):
    """A tool's result as JSON text, written by the API from CRM data."""

    role: Literal["tool"]
    tool_call_id: CallId
    content: str = Field(min_length=1, max_length=MAX_TOOL_RESULT)


Message = Annotated[
    UserMessage | AssistantMessage | ToolResultMessage, Field(discriminator="role")
]


class ToolSpec(Strict):
    name: ToolName
    description: str = Field(min_length=1, max_length=1_000)
    # A JSON schema the API writes (strict: every property required).
    parameters: dict[str, Any]


class TurnContext(Strict):
    """The agency's local time, worked out by the API (it owns agency time)."""

    local_now: datetime
    time_zone: str = Field(pattern=r"^[A-Za-z_]+(/[A-Za-z0-9_+-]+)*$", max_length=64)

    @field_validator("local_now")
    @classmethod
    def wall_clock(cls, value: datetime) -> datetime:
        if value.tzinfo is not None:
            raise ValueError("local_now is a wall-clock time, without an offset")
        return value


class TurnRequest(Strict):
    context: TurnContext
    messages: list[Message] = Field(min_length=1, max_length=MAX_MESSAGES)
    tools: list[ToolSpec] = Field(default=[], max_length=MAX_TOOLS)

    @field_validator("tools")
    @classmethod
    def unique_names(cls, tools: list[ToolSpec]) -> list[ToolSpec]:
        if len({tool.name for tool in tools}) != len(tools):
            raise ValueError("tool names must be unique")
        return tools


class ReplyResult(Strict):
    type: Literal["reply"] = "reply"
    text: str


class ToolCallsResult(Strict):
    type: Literal["tool_calls"] = "tool_calls"
    calls: list[ToolCall] = Field(min_length=1, max_length=MAX_CALLS_PER_TURN)


TurnResult = Annotated[ReplyResult | ToolCallsResult, Field(discriminator="type")]
