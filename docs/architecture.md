# Architecture

Current state of the system. Update this file in the same PR as any change to services, data flow or infrastructure.

## Services

| Service | Path | Runtime | Hosting | Status |
|---|---|---|---|---|
| Web | `apps/web` | Next.js 16 (App Router) | Vercel | Scaffolded |
| API | `apps/api` | NestJS 12 (Express) | Railway | Scaffolded |
| Worker | `apps/api/src/worker.ts` | NestJS, BullMQ | Railway | `media` queue: deletes Cloudinary assets |
| AI | `apps/ai` | FastAPI (Python 3.12) | Railway, private network only | Skeleton: `POST /v1/turns` proposes reply text or one tool call (ADR 0011); not called by the API yet |
| Database | `apps/api/prisma` | PostgreSQL 17 | Neon (local: Docker) | Schema, migrations and seed in place |
| Redis | — | Redis 7.4 | Railway (local: Docker) | Rate limits, sign-in lockout, cache, BullMQ queues |
| File storage | — | Cloudinary | Cloudinary | Listing photos (private originals, signed delivery URLs) |

## Request flow

```
browser → web (Next.js) → /api/* forwarded to the API (cookies stay first-party)

API request
  → pino-http          assigns requestId (X-Request-Id), logs the request at the end
  → helmet, cookie-parser, CORS, body limit
  → global guards, in order:
      ThrottlerGuard   per-IP limits in Redis (stricter on auth routes)
      CsrfGuard        X-CSRF-Token must match the realtia_csrf cookie (non-GET)
      JwtAuthGuard     access-token cookie, user reloaded; skipped for @Public()
      RolesGuard       @Roles(...)
  → ValidationPipe     (global, whitelist + forbidNonWhitelisted)
  → Controller → Service → Repository → PrismaService
  → AllExceptionsFilter  every error → one JSON shape (see errors.md)
```

Auth design and the production client-IP requirement: [adr/0005-authentication.md](adr/0005-authentication.md); no email verification: [adr/0006-no-email-verification.md](adr/0006-no-email-verification.md); admin dashboard and agents management: [adr/0007-admin-dashboard-and-agents.md](adr/0007-admin-dashboard-and-agents.md); file storage and the worker: [adr/0008-file-storage-and-queue.md](adr/0008-file-storage-and-queue.md); record scopes, duplicate guards and audited transactions: [adr/0009-record-scopes-and-transactions.md](adr/0009-record-scopes-and-transactions.md).

## What exists in the API

- `src/config/` — env schema (zod) and `AppConfigService` (typed getters; the only place that reads env). The app refuses to start on invalid env.
- `src/common/exceptions/` — `AppException`, common error codes, global filter.
- `src/common/logger/` — pino config, redaction, request IDs.
- `src/common/pipes/` — global validation pipe.
- `src/common/swagger/` — OpenAPI at `/docs` (not mounted in production).
- `src/common/security/` — `password-hasher` (argon2id): the only password hasher, used by the seed now and by auth later.
- `src/prisma/` — the single `PrismaService` (Prisma 7 + `pg` adapter, pool size from `DATABASE_POOL_SIZE`). With the adapter, `$connect()` does not open a connection; `/health/ready` is the real database check.
- `src/health/` — `GET /health/live` (process up), `GET /health/ready` (database and Redis reachable).
- `src/common/auth/`, `src/common/rate-limit/`, `src/common/redis/` — auth decorators and cookie contract, Redis throttler storage, shared Redis client.
- `src/common/storage/` — `StorageService` (adapter interface) and `CloudinaryStorageAdapter`: signed direct uploads, asset lookup, delete, signed delivery URLs. `findUploadedImageProblem()` checks an upload's real format and size. `MediaQueueService` enqueues deletions.
- `src/queues/` — BullMQ root config (`QueuesModule`, keys under `realtia:<env>:bull`), queue names, job payload types and default retry options.
- `src/worker.ts` + `src/worker.module.ts` — the worker process (no HTTP): runs `MediaProcessor` (`src/common/storage/processors/`).
- `src/modules/auth/` — sign-up (signs in at once), sign-in (portal and admin), refresh, sign-out, me; guards; token and session services.
- `src/modules/users/` — the only access to the `users` table.
- `src/modules/agents/` — admin-only agents management (`/api/admin/agents`): list (raw SQL with trigram search), detail stats, create with a one-time temporary password, edit, reset password, suspend, reactivate, delete. Rules in `agents.policy.ts`.
- `src/modules/admin-dashboard/` — admin-only dashboard sections (`/api/admin/dashboard/*`). Every figure is a database aggregate; sections are cached in Redis for 60 s per filter set (`src/common/cache/`). Periods are resolved in the agency time zone (`src/common/time/agency-period.ts`).
- `src/modules/access/` — `AccessService.scopeFor(user)`: the `RecordScope` (admin: whole agency; agent: their profile) that the CRM repositories put in their `WHERE`.
- `src/modules/owners/` — owners (`/api/owners`): agents list, create, edit and soft delete their own; admins read all (with an agent filter). Duplicate email/phone guarded by partial unique indexes; rules in `owners.policy.ts`.
- `src/modules/properties/` — listings (`/api/properties`) and their photos (`/api/properties/:id/photos`). One status machine (`property-status.machine.ts`); access and publish rules in `properties.policy.ts`; `PropertyAccess` locks the agent's own listing (`SELECT … FOR UPDATE`) for every write so photo changes never interleave. Other agents read `AVAILABLE`/`RESERVED`/`UNDER_OFFER` listings without the owner. Photo files are checked in storage before saving and removed by the worker after a delete or a refused upload; seed photos (`demo/` keys) are static files in the web app.
- `src/modules/clients/` — clients (`/api/clients`): list, detail, create, edit, status (`client-status.machine.ts`), preferences (one set per client, replaced whole), soft delete. Duplicate guards like owners. `ClientsService.holdForViewing()` locks a client and turns a lead active inside a viewing's transaction. `src/modules/lead-sources/` serves `GET /api/lead-sources`.
- `src/modules/viewings/` — viewings (`/api/viewings`): list (date range, filters), detail, book, reschedule, status (`viewing-status.machine.ts`), feedback. A booking locks the agent's profile row, then the listing (`PropertiesService.holdForViewing`), then the client (`ClientsService.holdForViewing`, which activates a lead), and checks overlaps inside that transaction. Other agents' viewings on an agent's listing are returned without client, notes or feedback.
- `src/prisma/transaction-runner.ts` — `TransactionRunner` (Unit of Work); repositories and `AuditService.record()` accept its `DbClient` handle so a write and its audit row commit together.
- `src/common/utils/phone.ts`, `src/common/utils/transforms.ts`, `src/common/pagination/`, `src/common/dto/money.dto.ts` — E.164 phones (`libphonenumber-js`, default SG), DTO transforms, paging and money shapes shared by every module.
- `src/modules/agent-dashboard/` — the signed-in agent's dashboard (`/api/agent/dashboard/*`, agents only): summary for this week / month / quarter vs the previous one, today's viewings, tasks due, pipeline with next steps, own activity feed, sales this year and the last six months. Every figure is a database aggregate over the agent's own records; not cached (small, per-agent queries on indexed columns). Rules in docs/business/agent-dashboard.md.
- `src/modules/audit/` — `AuditService.record()`: one `audit_logs` row per admin write, with before/after snapshots that never contain secrets. `AuditContext.source` (`USER` by default, `AI_ASSISTANT` for actions the assistant takes for an agent) is stored in `audit_logs.source` (ADR 0011).
- `src/common/ai/` — `AiService`, the client of the internal AI service (`POST /v1/turns` with the service token, a timeout and the request id; the answer is checked with zod).
- `src/modules/assistant/` — the agents' AI assistant (ADR 0011, docs/business/ai-assistant.md):
  - `/api/assistant/conversations`: list, detail, start and send (202). Sends are rate limited per agent (Redis) and a conversation runs one turn at a time (Redis lock).
  - Turns run in the worker (`assistant` queue, `AssistantTurnRunner`). The AI service only proposes one step. `ToolRegistry` checks it: the tool must be on the allowlist, its arguments must pass the schema and the DTO, and every record id must be one a tool returned in this conversation. The tool then runs through the owning module's own service as the agent, with `source: AI_ASSISTANT`. The tab refetches on the `assistant:changed` socket signal.
  - The six tools are in `tools/tool-list.ts`. `npm run assistant:tools` writes their schemas to `apps/ai/evals/tools.json`, and CI fails when that file is stale.
  - `change_deal_stage` waits for Confirm. `PendingActionsStore` keeps the prepared change in Redis for 5 minutes, and `/api/assistant/actions/:id/confirm|cancel` claims it once (GETDEL), so it runs exactly what the card showed.
  - Voice: `POST /api/assistant/transcriptions` (multipart field `audio`, in memory only, 5 MB, type checked from the first bytes, its own rate limit) forwards the clip to the AI service and returns the text. Nothing is sent by itself.
  - Admins read conversations, read only, at `/api/admin/agents/:agentId/assistant-conversations`. Opening one writes `assistant_conversation.viewed`.
  - A daily worker job (04:30) deletes steps older than 30 days, then conversations left empty. A PDPA erasure deletes the conversations that refer to the record, or to the client's deals or the owner's listings.
- Forced password change: users with `mustChangePassword` reach only `GET /auth/me` and `POST /auth/change-password` (`@AllowedDuringPasswordChange()`).
- `scripts/create-admin.ts` — `npm run admin:create`.
- `scripts/assistant-tools.ts` — `npm run assistant:tools` (`-- --check` in CI).

## What exists in the AI service (`apps/ai`)

- `app/config.py` — typed settings from env; refuses to start when invalid (names only in the error, never values).
- `app/security.py` — `X-Service-Token` check (constant time) on every `/v1` route; `/health` is open.
- `app/middleware.py` — request id (the API's `X-Request-Id`, or a new one), 256 KB body limit, one JSON log line per request (`app/log_config.py`). Conversation text and tool arguments are never logged.
- `app/turns/` — the turn contract (pydantic, unknown fields refused), the standing instructions, and `TurnService`: the model's answer is accepted only as a reply or one call to a tool offered in that request, with a JSON-object argument.
- `app/providers/` — `LlmProvider` interface and the OpenAI adapter (Responses API, strict function tools, one call at a time, `store: false`, timeout from env). `SpeechProvider` and `OpenAiSpeech` (`OPENAI_TRANSCRIBE_MODEL`) turn voice clips into text.
- `app/transcriptions/` — `POST /v1/transcriptions`: one raw audio clip (5 MB at most on this route, 256 KB elsewhere), its type checked from its first bytes, held in memory only, never logged.
- `evals/` — sample commands with the expected first step, and a live runner (`python -m evals.run`).

## What exists in the web app

- Security headers + CSP (`src/lib/security-headers.ts`), env validation (`src/lib/env.ts`, `src/config/server-env.ts`), `/api/*` forwarding (`next.config.ts`).
- Root `error.tsx` and `not-found.tsx`.
- `src/lib/api-client.ts` — the one API client: CSRF header, error shape, one refresh-and-retry on 401 (shared across tabs with a Web Lock).
- Pages: `/` (landing), `/sign-in`, `/sign-up`, `/admin/sign-in` (unlinked, noindex), `/account`, `/change-password`. Auth UI lives in `src/features/auth/`.
- Admin area (`app/(admin)/`, admins only): `/admin/dashboard` (`src/features/admin-dashboard/`), `/admin/agents` and `/admin/agents/[id]` (`src/features/agents/`). The agent and admin shells share `components/layout/app-shell.tsx`; each role has its own nav list in `nav-items.ts`.
- Owners (`src/features/owners/`): agent `/owners` and `/owners/[id]` (create/edit Sheet, delete confirmation); admin `/admin/owners` and `/admin/owners/[id]`, the same views in read-only mode with an agent column and filter.
- Properties (`src/features/properties/`): agent `/properties` (grid/table, filters, "My / All listings"), `/properties/new`, `/properties/[id]` (gallery, status actions, photo manager with direct uploads to Cloudinary, drag-and-drop and arrow-button reordering) and `/properties/[id]/edit`; admin `/admin/properties` and detail, read only. Photos use `next/image` unoptimized (the CDN already resizes); the CSP allows images from the agency's Cloudinary account and uploads to `api.cloudinary.com`.
- Clients (`src/features/clients/`): agent `/clients` (table, filters, create/edit Sheet) and `/clients/[id]` (contact, status actions with the lost reason, preferences editor); admin `/admin/clients` and detail, read only.
- Viewings (`src/features/viewings/`): agent `/viewings` (day, week and month calendar built in-house, plus a list; book and reschedule Sheets; a detail Sheet with status actions and feedback); admin `/admin/viewings`, read only. Client and listing pages show their viewings (`RelatedViewings`).
- Assistant (`src/features/assistant/`): a floating **Assistant** button (agents, bottom right, with a once-per-session hint) opens a pop-up with Voice (default; starts listening at once), Chat and "What I can do" views, the conversation, action lines linking to the record, confirm cards (Confirm / Cancel), the last 30 days' conversations, and a mic button (`MediaRecorder`, at most 60 s; the text goes into the input box for the agent to check). The open conversation refetches on `assistant:changed`, and polls while a turn runs. Admins read an agent's conversations on the agent's page, **Assistant conversations** tab. `Permissions-Policy` allows the microphone on this site only.
- Shared list pieces: `components/list/` (pagination, sortable header, table skeleton, row click) and `hooks/use-debounced.ts`.

## Database (`apps/api/prisma`)

- `schema.prisma` — 25 models and 22 enums from `docs/database_rules.md` §4.
- `migrations/` — `create_initial_schema` (Prisma-generated), `add_check_constraints` and `add_search_and_partial_indexes` (custom SQL: `pg_trgm`, trigram, partial and unread-notification indexes).
- `seed.ts` + `seed/` — idempotent demo data (wipes local tables first). Guarded: refuses production and non-local hosts.
- CI applies every migration to an empty Postgres 17, fails on schema/migration drift, and runs the seed.
- Not yet enforced (service layer, comes with features): role checks for `Client`/`Owner`/`AgentProfile` links, `Deal.dealType` = `Property.listingType`, the deal stage state machine.

## Not built yet (added when a feature needs them)

Business-feature repositories, Google sign-in, Socket.io gateway with Redis adapter, Sentry, R2 adapter for private documents, a performance seed (10k+ rows for `EXPLAIN ANALYZE`, §5.6).
