"""The eval harness itself: cases load, and scoring is right."""

import asyncio

from app.providers.base import ModelOutput, RawToolCall
from app.turns.schemas import ReplyResult, ToolCall, ToolCallsResult
from evals.run import score
from evals.scoring import Case, load_cases, load_tools, passes
from tests.conftest import FakeProvider


def call(name: str, **arguments: object) -> ToolCallsResult:
    return ToolCallsResult(calls=[ToolCall(id="c1", name=name, arguments=arguments)])


def test_cases_and_tools_load_and_agree() -> None:
    cases = load_cases()
    tool_names = {tool.name for tool in load_tools()}
    assert len({case.id for case in cases}) == len(cases)
    for case in cases:
        assert case.expect.get("reply") or case.expect["tool"] in tool_names


def test_scores_tool_name_and_arguments() -> None:
    case = Case(
        "t", "Call the bank", {"tool": "create_task", "arguments": {"title": "bank"}}
    )
    assert passes(case, call("create_task", title="Call the Bank"))
    assert not passes(case, call("create_task", title="Call mum"))
    assert not passes(case, call("log_note", title="bank"))
    assert not passes(case, ReplyResult(text="Done"))


def test_scores_a_reply_case() -> None:
    case = Case("r", "Book a viewing", {"reply": True})
    assert passes(case, ReplyResult(text="For which client?"))
    assert not passes(case, call("get_my_day"))


def test_a_failed_turn_counts_as_a_fail() -> None:
    provider = FakeProvider()
    provider.output = ModelOutput(text="", calls=[RawToolCall("c1", "nope", "{}")])
    case = Case("x", "hi", {"tool": "get_my_day"})
    assert asyncio.run(score(provider, [case])) == [(case, False)]
