"""Live eval: runs every case against the real provider and scores it.

Needs the service's env (OPENAI_API_KEY, OPENAI_MODEL, ...). Run from apps/ai:
    python -m evals.run [--min-score 0.9]
Exits 1 below the minimum score. Case text is fixed sample text, never CRM data.
"""

import argparse
import asyncio
import sys
from datetime import datetime

from app.config import get_settings
from app.errors import AppError
from app.providers.base import LlmProvider
from app.providers.openai_provider import OpenAiProvider
from app.turns.schemas import TurnContext, TurnRequest, UserMessage
from app.turns.service import TurnService
from evals.scoring import Case, load_cases, load_tools, passes

# Cases are written for this moment (a Sunday), so "Tuesday" is 22 December.
EVAL_CONTEXT = TurnContext(
    local_now=datetime(2026, 12, 20, 10, 0), time_zone="Asia/Singapore"
)


async def score(provider: LlmProvider, cases: list[Case]) -> list[tuple[Case, bool]]:
    service = TurnService(provider)
    tools = load_tools()
    results: list[tuple[Case, bool]] = []
    for case in cases:
        request = TurnRequest(
            context=EVAL_CONTEXT,
            messages=[UserMessage(role="user", content=case.say)],
            tools=tools,
        )
        try:
            results.append((case, passes(case, await service.run(request))))
        except AppError:
            results.append((case, False))
    return results


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--min-score", type=float, default=0.9)
    args = parser.parse_args()
    settings = get_settings()
    provider = OpenAiProvider.create(
        settings.openai_api_key, settings.openai_model, settings.openai_timeout_seconds
    )
    results = asyncio.run(score(provider, load_cases()))
    for case, ok in results:
        print(f"{'PASS' if ok else 'FAIL'}  {case.id}")
    total = sum(ok for _, ok in results) / len(results)
    print(f"score {total:.2f} (minimum {args.min_score:.2f})")
    return 0 if total >= args.min_score else 1


if __name__ == "__main__":
    sys.exit(main())
