# Architecture

Current state of the system. Update this file in the same PR as any change to services, data flow or infrastructure.

## Services

| Service | Path | Runtime | Hosting | Status |
|---|---|---|---|---|
| Web | `apps/web` | Next.js 16 (App Router) | Vercel | Scaffolded |
| API | `apps/api` | NestJS 12 (Express) | Railway | Scaffolded |
| Worker | `apps/api/src/worker.ts` | NestJS, BullMQ | Railway | Not started (added with the first queue) |
| AI | `apps/ai` | FastAPI | — | Not started |
| Database | — | PostgreSQL 17 | Neon (local: Docker) | No schema yet |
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
- `src/prisma/` — the single `PrismaService` (Prisma 7 + `pg` adapter, pool size from `DATABASE_POOL_SIZE`). With the adapter, `$connect()` does not open a connection; `/health/ready` is the real database check.
- `src/health/` — `GET /health/live` (process up), `GET /health/ready` (database reachable).

## What exists in the web app

- Security headers + CSP (`src/lib/security-headers.ts`), env validation (`src/lib/env.ts`).
- Root `error.tsx` and `not-found.tsx`.

## Not built yet (added when a feature needs them)

Auth (JWT + `RolesGuard`), Redis client, cache, rate limiting with Redis storage, BullMQ worker, Socket.io gateway with Redis adapter, Sentry, file storage adapter, seed data, TanStack Query + API client in the web app.
