"""Request bodies for the turn tests."""

from typing import Any

GET_MY_DAY: dict[str, Any] = {
    "name": "get_my_day",
    "description": "Today's viewings and tasks.",
    "parameters": {
        "type": "object",
        "properties": {},
        "required": [],
        "additionalProperties": False,
    },
}


def turn_body(**over: Any) -> dict[str, Any]:
    body: dict[str, Any] = {
        "context": {"local_now": "2026-12-20T10:00:00", "time_zone": "Asia/Singapore"},
        "messages": [{"role": "user", "content": "What's on today?"}],
        "tools": [GET_MY_DAY],
    }
    body.update(over)
    return body
