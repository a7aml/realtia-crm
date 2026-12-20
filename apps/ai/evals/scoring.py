"""Scores one turn against a case: the right first step, and key arguments.

String arguments match when the expected text appears in the actual value,
ignoring case, so "bank" matches "Call the bank".
"""

import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from app.turns.schemas import ToolSpec, TurnResult

EVALS_DIR = Path(__file__).parent


@dataclass(frozen=True)
class Case:
    id: str
    say: str
    expect: dict[str, Any]


def load_cases() -> list[Case]:
    raw = json.loads((EVALS_DIR / "cases.json").read_text(encoding="utf-8"))
    return [Case(**item) for item in raw]


def load_tools() -> list[ToolSpec]:
    raw = json.loads((EVALS_DIR / "tools.json").read_text(encoding="utf-8"))
    return [ToolSpec(**item) for item in raw]


def _matches(expected: object, actual: object) -> bool:
    if isinstance(expected, str) and isinstance(actual, str):
        return expected.lower() in actual.lower()
    return expected == actual


def passes(case: Case, result: TurnResult) -> bool:
    if case.expect.get("reply"):
        return result.type == "reply"
    if result.type != "tool_calls":
        return False
    call = result.calls[0]
    expected_args: dict[str, object] = case.expect.get("arguments", {})
    return call.name == case.expect["tool"] and all(
        _matches(value, call.arguments.get(key)) for key, value in expected_args.items()
    )
