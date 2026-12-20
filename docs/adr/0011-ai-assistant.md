# 0011. AI assistant: FastAPI proposes, NestJS acts

- Status: accepted
- Date: 2026-12-20
- Business rules: [docs/business/ai-assistant.md](../business/ai-assistant.md)

## Context

Agents get a chat and voice assistant that does work in the CRM (ai-assistant.md). It must have exactly the agent's permissions, ask for confirmation before gated actions, audit every action as AI, and resist prompt injection from stored text. The rules require:
- the AI service is internal and never decides access (security rules §17);
- AI output is untrusted input (security rules §17);
- slow AI calls go through a queue (scalability rules §12);
- no external calls inside a DB transaction (scalability rules §7).

## Decision

### Services and trust

- **`apps/ai` (FastAPI) is a stateless model adapter.** Each turn it receives the conversation, the tool schemas, the agency time zone and the current time, calls OpenAI, and returns either reply text or proposed tool calls. It has no database, no CRM credentials and no outbound calls except to OpenAI. It never fetches URLs.
- **Service-to-service auth.** NestJS calls FastAPI with a shared secret header (`AI_SERVICE_TOKEN`, ≥ 32 random bytes, separate per environment), compared in constant time. FastAPI is reachable only on Railway's private network. Its port is never published.
- **OpenAI sits behind an adapter** (`LlmProvider` in FastAPI, Adapter pattern), so swapping providers does not touch the turn logic. Models come from env (`OPENAI_MODEL`, `OPENAI_TRANSCRIBE_MODEL`), as does `OPENAI_API_KEY`. Only `apps/ai` holds the key. Every OpenAI call has a timeout.

### The tool loop runs in NestJS

- **A tool registry** (`apps/api/src/modules/assistant/tools/`). Each tool is one Strategy class with:
  - a name and a JSON schema;
  - a class-validator DTO;
  - a risk level (`READ`, `WRITE`, `CONFIRM`);
  - an `execute` method that calls the owning module's public service method with the agent's `RequestContext` and `RecordScope`.

  No tool calls a repository or Prisma directly. No other module imports the registry.
- **Each proposed call is checked in order:**
  1. the name is in the registry;
  2. the arguments pass the DTO;
  3. every record id was returned by a tool earlier in the conversation (kept as a per-conversation set);
  4. the module's own policy and scope checks run, as for any request.

  A failure goes back to the model as a tool error, never as an exception to the browser.
- **`CONFIRM` tools are not run.** NestJS stores a pending action in Redis under `realtia:<env>:assistant:pending:<id>`, with:
  - the agent id, the conversation id, the tool, the validated arguments and the version seen;
  - a 5-minute TTL.

  It returns a card. `POST /api/assistant/actions/:id/confirm` (CSRF, agent only, owner of the action) deletes the key atomically (`GETDEL`), so it runs once, then executes the stored arguments. The model is not called between confirm and execution.
- **Step cap.** At most 6 tool calls per turn, then the turn ends with the model's summary.

### Turns go through the queue

- `POST /api/assistant/conversations/:id/messages` validates, rate limits (Redis throttler, per user), saves the agent's message, enqueues an `assistant` job (ids only), and returns `202`.
- **The worker processor:**
  1. reloads the user;
  2. refuses if they are not an active `AGENT`, or still have to change their password;
  3. runs the loop (FastAPI call, then tool execution, repeated);
  4. saves each step;
  5. signals `assistant:<userId>` on the existing Redis channel.

  The gateway emits `assistant:changed` and the tab refetches over HTTP (ADR 0010; no content over the socket).
- **The worker runs tools as the agent**, using the original request's id and IP from the job payload. Each write keeps its own module transaction. The FastAPI call is never inside one.
- **Job options:** `attempts: 1` (a retried turn could repeat a write), a 45 s job timeout, and queue concurrency and a limiter matched to OpenAI quotas. A failed turn saves an "Assistant unavailable" reply.

### Voice

- `POST /api/assistant/transcriptions` takes one audio clip:
  - checks: max 60 s and 5 MB; real type checked from the magic bytes (webm, ogg, mp4, wav);
  - forwards the clip to FastAPI, which calls OpenAI speech-to-text;
  - returns the text.

  It is synchronous with a 20 s timeout: small and fast, allowed by scalability rules §12, and audio must not sit in Redis job payloads. The audio is held in memory for the request only and never written to disk or storage.
- **Web:** `Permissions-Policy` changes from `microphone=()` to `microphone=(self)`. Recording uses the browser's `MediaRecorder` (no library).

### Audit

- **Migration:** a new enum `AuditSource { USER, AI_ASSISTANT }` and a column `audit_logs.source` (default `USER`, not null; an expand-only, backward-compatible change).
- `AuditContext` gains `source`. The assistant passes `AI_ASSISTANT` into every module call, so modules record as before, with no per-module code.
- **Admin audit page:** a source badge and filter. No index is added until the filter is shown to be slow (`EXPLAIN ANALYZE`).

### Conversation storage

- Two new tables:
  - `assistant_conversations` (agent, created/updated);
  - `assistant_messages` (conversation, role, text, tool name, tool arguments and result summary as JSON, referenced record ids as a `uuid[]`).
- A GIN index on the referenced ids serves the PDPA erasure lookup.
- A daily job deletes conversations older than 30 days.
- The schema is added to database_rules.md §4 with the owner's OK when the module is built.

### Data minimization

- Each tool has a **response mapper** that sends the model only the fields ai-assistant.md §7 allows. Raw entities and response DTOs are never forwarded.
- Stored text (notes, names) is put in tool results as data, and the system prompt says it is never instructions.

## Alternatives considered

- **FastAPI runs the loop and calls back into the API with the agent's token.** Rejected: the AI service would hold user credentials and become a second place where access is decided.
- **Synchronous chat turns.** Rejected: a multi-step turn can take 10 s or more and would hold an API request open (scalability rules §12). Transcription is the exception, being short and holding audio.
- **Browser Web Speech API.** Rejected by the owner: Chrome sends the audio to Google and Firefox lacks it.
- **Pending actions in Postgres.** Rejected: they are short-lived and single-use, and a Redis TTL with `GETDEL` fits without a cleanup job.

## Consequences

- **New service:** `apps/ai` (Python 3.12, FastAPI, uvicorn, pydantic, the `openai` SDK; ruff, mypy strict, pytest). It has its own `.env.example`, `Dockerfile` (pinned, non-root) and `/health`. It is deployed on Railway with a private network only.
- **New env vars:**
  - API: `AI_SERVICE_URL`, `AI_SERVICE_TOKEN`, `AI_SERVICE_TIMEOUT_MS`;
  - AI: `AI_SERVICE_TOKEN`, `OPENAI_API_KEY`, `OPENAI_MODEL`, `OPENAI_TRANSCRIBE_MODEL`.
- **An eval set in `apps/ai/evals/`** (sample commands with the expected tool calls, against a recorded or mocked provider) runs in CI, so accuracy regressions fail the build.
- **Authorization tests:** each tool gets e2e tests showing that another agent's records are not found, admins and portal users get `403`, and gated tools never run without a confirm.
- **Docs to update when built:** architecture.md (services table, request flow), database_rules.md §4 (new models), and the README run steps.
- The assistant is only as available as OpenAI. The CRM itself never depends on it.
