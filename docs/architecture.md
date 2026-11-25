# Architecture

Current state of the system. Update this file in the same PR as any change to services, data flow or infrastructure.

## Services

| Service | Path | Runtime | Hosting | Status |
|---|---|---|---|---|
| Web | `apps/web` | Next.js 16 (App Router) | Vercel | Scaffolded |
| API | `apps/api` | NestJS 12 (Express) | Railway | Scaffolded |
| Worker | `apps/api/src/worker.ts` | NestJS, BullMQ | Railway | Not started (added with the first queue) |
| AI | `apps/ai` | FastAPI | — | Not started |
| Database | `apps/api/prisma` | PostgreSQL 17 | Neon (local: Docker) | Schema, migrations and seed in place |
| Redis | — | Redis 7.4 | Railway (local: Docker) | Available locally, not used yet |

## Request flow (API)

```
request
  → pino-http          assigns requestId (X-Request-Id), logs the request at the end
  → helmet, CORS, body limit
  → ValidationPipe     (global, whitelist + forbidNonWhitelisted)
  → Controller → Service → Repository → PrismaService
  → AllExceptionsFilter  every error → one JSON shape (see errors.md)
```

## What exists in the API

- `src/config/` — env schema (zod) and `AppConfigService` (typed getters; the only place that reads env). The app refuses to start on invalid env.
- `src/common/exceptions/` — `AppException`, common error codes, global filter.
- `src/common/logger/` — pino config, redaction, request IDs.
- `src/common/pipes/` — global validation pipe.
- `src/common/swagger/` — OpenAPI at `/docs` (not mounted in production).
- `src/common/security/` — `password-hasher` (argon2id): the only password hasher, used by the seed now and by auth later.
- `src/prisma/` — the single `PrismaService` (Prisma 7 + `pg` adapter, pool size from `DATABASE_POOL_SIZE`). With the adapter, `$connect()` does not open a connection; `/health/ready` is the real database check.
- `src/health/` — `GET /health/live` (process up), `GET /health/ready` (database reachable).

## What exists in the web app

- Security headers + CSP (`src/lib/security-headers.ts`), env validation (`src/lib/env.ts`).
- Root `error.tsx` and `not-found.tsx`.

## Database (`apps/api/prisma`)

- `schema.prisma` — 25 models and 22 enums from `docs/database_rules.md` §4.
- `migrations/` — `create_initial_schema` (Prisma-generated), `add_check_constraints` and `add_search_and_partial_indexes` (custom SQL: `pg_trgm`, trigram, partial and unread-notification indexes).
- `seed.ts` + `seed/` — idempotent demo data (wipes local tables first). Guarded: refuses production and non-local hosts.
- CI applies every migration to an empty Postgres 17, fails on schema/migration drift, and runs the seed.
- Not yet enforced (service layer, comes with features): role checks for `Client`/`Owner`/`AgentProfile` links, `Deal.dealType` = `Property.listingType`, the deal stage state machine.

## Not built yet (added when a feature needs them)

Repositories, Auth (JWT + `RolesGuard`), Redis client, cache, rate limiting with Redis storage, BullMQ worker, Socket.io gateway with Redis adapter, Sentry, file storage adapter, a performance seed (10k+ rows for `EXPLAIN ANALYZE`, §5.6), TanStack Query + API client in the web app.
