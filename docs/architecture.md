# Architecture

Current state of the system. Update this file in the same PR as any change to services, data flow or infrastructure.

## Services

| Service | Path | Runtime | Hosting | Status |
|---|---|---|---|---|
| Web | `apps/web` | Next.js 16 (App Router) | Vercel | Built: landing page, public listings, staff app (agent and admin), client and owner portals |
| API | `apps/api` | NestJS 12 (Express) | Railway | Built: every module in `docs/business/` |
| Worker | `apps/api/src/worker.ts` | NestJS, BullMQ | Railway | Queues `media`, `pipeline`, `exports`, `privacy` (see below) |
| AI | `apps/ai` | FastAPI | — | Not started |
| Database | `apps/api/prisma` | PostgreSQL 17 | Neon (local: Docker) | Schema, migrations and seed in place |
| Redis | — | Redis 7.4 | Railway (local: Docker) | Rate limits, sign-in lockout, cache, BullMQ queues, realtime notification signals (pub/sub) |
| File storage | — | Cloudinary | Cloudinary | Listing photos (private originals, signed delivery URLs); private documents and signed contracts (authenticated delivery, short-lived signed URLs) |

Nothing is deployed yet: the hosting column is the plan. CI (`.github/workflows/ci.yml`) runs the checks on every push.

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

Auth design and the production client-IP requirement: [adr/0005-authentication.md](adr/0005-authentication.md); no email verification: [adr/0006-no-email-verification.md](adr/0006-no-email-verification.md); admin dashboard and agents management: [adr/0007-admin-dashboard-and-agents.md](adr/0007-admin-dashboard-and-agents.md); file storage and the worker: [adr/0008-file-storage-and-queue.md](adr/0008-file-storage-and-queue.md); record scopes, duplicate guards and audited transactions: [adr/0009-record-scopes-and-transactions.md](adr/0009-record-scopes-and-transactions.md); realtime notifications: [adr/0010-realtime-notifications.md](adr/0010-realtime-notifications.md).

## What exists in the API

- `src/config/` — env schema (zod) and `AppConfigService` (typed getters; the only place that reads env). The app refuses to start on invalid env.
- `src/common/exceptions/` — `AppException`, common error codes, global filter.
- `src/common/logger/` — pino config, redaction, request IDs.
- `src/common/pipes/` — global validation pipe.
- `src/common/swagger/` — OpenAPI at `/docs` (not mounted in production).
- `src/common/security/` — `password-hasher` (argon2id): the only password hasher, used by auth and the seed.
- `src/prisma/` — the single `PrismaService` (Prisma 7 + `pg` adapter, pool size from `DATABASE_POOL_SIZE`). With the adapter, `$connect()` does not open a connection; `/health/ready` is the real database check.
- `src/health/` — `GET /health/live` (process up), `GET /health/ready` (database and Redis reachable).
- `src/common/auth/`, `src/common/rate-limit/`, `src/common/redis/` — auth decorators and cookie contract, Redis throttler storage, shared Redis client.
- `src/common/storage/` — `StorageService` (adapter interface) and `CloudinaryStorageAdapter`: signed direct uploads, asset lookup, delete, signed delivery URLs. `findUploadedImageProblem()` checks an upload's real format and size. `MediaQueueService` enqueues deletions.
- `src/queues/` — BullMQ root config (`QueuesModule`, keys under `realtia:<env>:bull`), queue names, job payload types and default retry options.
- `src/worker.ts` + `src/worker.module.ts` — the worker process (no HTTP). Every job carries the request's id (`JobMeta.correlationId`) so its logs match the request that queued it. Queues:
  - `media` — `MediaProcessor` (`src/common/storage/processors/`): deletes Cloudinary assets.
  - `pipeline` — `src/modules/pipeline-jobs/` (scheduler + processor): offer expiry (every 15 minutes), contract lifecycle (reminders and expiry), large reassignments, task and message reminders, audit-log and notification retention, document purge.
  - `exports` — builds CSV exports of reports and cleans up expired files.
  - `privacy` — builds personal data copies, deletes erased people's files, and daily upkeep.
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
- `src/modules/audit/` — `AuditService.record()`: one `audit_logs` row per important write, in the write's transaction, with before/after snapshots that never contain secrets. `src/modules/audit-log/` — the admin's audit log (`/api/admin/audit-log`) with filters; its CSV export goes through `exports`.
- `src/modules/deals/` — deals (`/api/deals`): pipeline board and list, detail, create, edit, stage moves through one state machine (`deal-stage.machine.ts`), lose with a reason, and closing (`deal-closing.service.ts`: the deal is won, the listing becomes `SOLD` or `RENTED`, other open deals on it are lost). `deals.policy.ts` enforces `Deal.dealType` = `Property.listingType`.
- `src/modules/offers/` — offers on a deal (`/api/deals/:dealId/offers`): record, counter, accept, reject, withdraw; expiry runs in the `pipeline` queue.
- `src/modules/contracts/` — the deal's contract (`/api/deals/:dealId/contract`): dates, price, the signed PDF (private file, 5-minute download link); `contract-lifecycle.service.ts` sends reminders and expires contracts.
- `src/modules/commissions/` — commissions (`/api/commissions`) from won deals at the agent's rates: approve, mark as paid (bulk), adjust, cancel; adjustments in `commission_adjustments`.
- `src/modules/tasks/` and `src/modules/activities/` — tasks (`/api/tasks`, grouped by due date, linked to a record) and the activity log (`/api/activities`: calls, emails, meetings, notes…).
- `src/modules/documents/` — documents on records (`/api/documents`): private uploads to Cloudinary, signed download links, types and deletion rules.
- `src/modules/messages/` and `src/modules/notifications/` — in-app conversations between an agent and a client or owner, and notifications (`/api/notifications`). `NotificationsGateway` (Socket.io at `/api/socket.io`) tells an open tab to refetch after the change commits (ADR 0010).
- `src/modules/reports/`, `src/modules/reporting/`, `src/modules/exports/` — report tables (`/api/reports`), their shared metrics and scopes, and queued CSV exports (`/api/exports`).
- `src/modules/search/` — global search (`/api/search`) across clients, owners, properties and deals within the user's scope.
- `src/modules/settings/` — agency settings (`/api/admin/settings` for admins, `/api/agency` for the name every user reads). `src/modules/lead-sources/` — lead sources, managed by admins.
- `src/modules/reassignment/` — moving an agent's work to other agents (`/api/admin/reassignments`); large moves run in the `pipeline` queue.
- `src/modules/privacy/` — personal data requests (`/api/admin/privacy-requests`, `/api/privacy`): copies and erasure (pdpa.md).
- `src/modules/portal/`, `src/modules/owner-portal/`, `src/modules/portal-links/` — public listings (`/api/public/listings`) and the client portal (`/api/portal`), the owner portal (`/api/owner`), and linking a portal login to a client or owner record (role checked: a client login only to a client record, an owner login only to an owner record).
- Forced password change: users with `mustChangePassword` reach only `GET /auth/me` and `POST /auth/change-password` (`@AllowedDuringPasswordChange()`).
- `scripts/create-admin.ts` — `npm run admin:create`.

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
- Shared list pieces: `components/list/` (pagination, sortable header, table skeleton, row click) and `hooks/use-debounced.ts`.
- Pipeline (`src/features/deals/`): agent `/deals` (board with native drag between stages, and a list) and `/deals/[id]` (stage history, offers, contract); admin `/admin/deals`, read only.
- Agent work: `/dashboard` (`src/features/dashboard/`), `/tasks` (`src/features/tasks/`), activities and documents on every record page (`src/features/activities/`, `src/features/documents/`), `/documents`, `/commissions`, `/reports` and `/reports/[report]`, `/exports`, `/messages`, `/notifications`, `/profile`.
- Admin area also has `/admin/commissions`, `/admin/documents`, `/admin/reports`, `/admin/exports`, `/admin/lead-sources`, `/admin/unassigned-work` (reassignment), `/admin/privacy-requests`, `/admin/audit-log`, `/admin/settings`, `/admin/notifications`, `/admin/profile`.
- Global search in the top bar (`src/features/search/`); the notification bell listens on the socket and falls back to polling every 60 seconds.
- Public and portals: `/` (landing, `src/features/landing/`: copy in `content.ts`, screenshots in `public/landing/`), `/listings` and `/listings/[id]` (public); client portal `/portal`, `/portal/saved`, `/portal/viewings`, `/portal/deals`, `/portal/documents`, `/portal/preferences`, `/portal/notifications` (`src/features/portal/`); owner portal `/owner`, `/owner/properties`, `/owner/viewings`, `/owner/documents`, `/owner/notifications` (`src/features/owner-portal/`); `/messages` and `/account` are shared by both portals.
- Motion: the `motion` library loaded lazily (`providers/app-providers.tsx`), shared tokens in `src/lib/motion.ts` and `--motion-*` CSS variables, helpers in `src/components/motion/` (page transition, reveal, count-up). Reduced motion keeps fades only. Toasts go through `src/lib/toast.ts` (errors stay until closed).

## Database (`apps/api/prisma`)

- `schema.prisma` — 29 models and 28 enums, started from `docs/database_rules.md` §4 and extended by each module.
- `migrations/` — 37 migrations. The first three: `create_initial_schema` (Prisma-generated), `add_check_constraints` and `add_search_and_partial_indexes` (custom SQL: `pg_trgm`, trigram, partial and unread-notification indexes); each module since adds its own.
- `seed.ts` + `seed/` — idempotent demo data (wipes local tables first). Guarded: refuses production and non-local hosts.
- CI applies every migration to an empty Postgres 17, fails on schema/migration drift, and runs the seed.
- Enforced in the service layer, not by the database: role checks for `Client`/`Owner` portal links (`portal-links`), `Deal.dealType` = `Property.listingType` (`deals.policy.ts`), the deal stage state machine (`deal-stage.machine.ts`).

## Not built yet (added when a feature needs them)

Google sign-in, Sentry, the user ID in log context, a performance seed (10k+ rows for `EXPLAIN ANALYZE`, §5.6), deployment, and the AI service. No Socket.io Redis adapter is needed while one API instance runs (ADR 0010). Private documents use Cloudinary instead of R2 (storage.md §1).
