# apps/ai

Internal AI service for the agent assistant: Python + FastAPI. Only the NestJS
API calls it. Design: [docs/adr/0011-ai-assistant.md](../../docs/adr/0011-ai-assistant.md);
rules: [docs/business/ai-assistant.md](../../docs/business/ai-assistant.md).

It turns a conversation into either reply text or one proposed tool call. It
has no database and never runs a tool: the API validates every proposal,
checks access and runs it as the agent.

## Endpoints

| Route | Auth | Purpose |
|---|---|---|
| `GET /health` | none | Liveness |
| `POST /v1/turns` | `X-Service-Token` | One model step: `{context, messages, tools}` → `{"type": "reply", text}` or `{"type": "tool_calls", calls}` |

Errors use the API's shape (`docs/errors.md`). The API sends its
`X-Request-Id`, which appears on every log line.

## Run locally

```bash
cd apps/ai
python -m venv .venv
.venv/Scripts/activate          # Windows; on macOS/Linux: source .venv/bin/activate
pip install -r requirements-dev.txt
cp .env.example .env            # then fill in real values
# load .env into your shell, then:
uvicorn app.main:build_app --factory --port 8000 --reload
```

## Checks

```bash
ruff format --check . && ruff check . && mypy && pytest
```

## Evals (accuracy)

`evals/cases.json` holds sample commands and the first step expected for each
(`evals/tools.json`: the API's tool schemas, written by `npm run
assistant:tools` in `apps/api`; never edit it by hand, CI fails when it is
stale). `pytest` checks the harness; the live run calls OpenAI:

```bash
python -m evals.run --min-score 0.9
```

## Dependencies

`requirements.txt` pins every runtime package (from `pip freeze`).
`requirements-dev.txt` adds ruff, mypy and pytest. Ask the owner before adding
a package (CLAUDE.md).
