# Scalability Rules & Best Practices

The system must be able to grow from one instance to many without a rewrite.
This file defines how we design for scale: stateless services, Redis, queues, caching, rate limiting and efficient database access.

**Balance rule:** design so scaling is *possible*, but do not build infrastructure before it is needed (see YAGNI in `engineering-principles.md`). Every rule here is cheap to follow from day one; expensive things are marked **(later)**.

---

## 0. Golden Rules

1. **The API is stateless.** Any request can hit any instance. No user data, sessions, files or caches in process memory.
2. **Slow or unreliable work goes to a queue**, never inside the HTTP request.
3. **Shared state lives in Redis or Postgres**, never in a variable on one server.
4. **Every list is paginated. Every query is indexed.**
5. **Everything has a limit:** request size, page size, rate, timeout, retries.
6. **Measure before optimizing.** Fix real bottlenecks, not imagined ones.

---

## 1. Infrastructure Overview

**Hosting:**
- **Frontend (Next.js):** Vercel
- **Backend (NestJS API + worker) and Redis:** Railway (separate services in one Railway project; scale API and worker replicas independently)
- **Database:** Neon

```
            ┌──────────────┐
 Browser ──▶│  Next.js     │ (Vercel, CDN)
            └──────┬───────┘
                   ▼
            ┌──────────────┐      ┌──────────┐
            │ NestJS API   │─────▶│ Postgres │ (Neon, pooled)
            │ (Railway)    │      └──────────┘
            └──┬───────┬───┘
               │       │ enqueue
               ▼       ▼
           ┌───────┐ ┌──────────────┐
           │ Redis │◀│ Worker       │ (Railway, BullMQ)
           └───────┘ └──────────────┘
                         │
                         ▼
              External services (email, storage, AI service later)
```

- **API** handles HTTP + WebSocket only.
- **Worker** is a separate process (same codebase, different entry point) that consumes queues.
- **Redis** is shared: cache, rate limit store, queues, Socket.io adapter, locks.
- API and worker scale **independently**.

### Redis hosting
- **Local:** Redis in `docker-compose.yml` (pinned version, bound to `127.0.0.1`).
- **Production:** Redis on **Railway**, in the same project as the API and worker, connected over Railway's private network. Connection via `REDIS_URL` env var.

---

## 2. Stateless API

- No in-memory sessions, caches, counters, maps of connected users or uploaded files on the API server.
- Auth is token-based (JWT); revocation lists / refresh tokens live in Postgres or Redis.
- Uploaded files go straight to cloud storage.
- No local file system writes except temp files that are deleted in the same request.
- Config comes only from env vars, so every instance is identical.
- Scheduled jobs must not run in every API instance (see §6).

---

## 3. Queues & Background Jobs (BullMQ + Redis)

### What goes into a queue
Anything that is **slow, retryable, or not needed for the HTTP response**:
- Sending emails / SMS / push notifications
- Creating in-app notifications for many users
- Image processing (resize, strip EXIF), document processing
- Generating PDFs and reports
- Webhooks to / from external services
- Data imports / exports
- Cleanup jobs (expired tokens, old temp data)
- **(later)** All calls to the AI service

### What stays in the request
- Validation, authorization, the main database write, and the response.
- Pattern: **write to DB → enqueue job → return response immediately.**

### Implementation rules
- Use **BullMQ** via `@nestjs/bullmq`.
- One queue per domain area (e.g. `email`, `notifications`, `media`, `reports`). Queue names are constants, not strings scattered in code.
- Producers live in services; **processors live in the worker app** in a `processors/` folder per module.
- Job payloads are **small and serializable**: pass IDs, not whole objects. The processor loads fresh data from the DB.
- Every job payload has a typed interface / DTO and is validated in the processor.

### Reliability
- **Retries with exponential backoff** on every job (e.g. `attempts: 5`, `backoff: { type: 'exponential', delay: 2000 }`).
- **Jobs must be idempotent:** running the same job twice must not send two emails or create duplicates. Use a stable `jobId` / idempotency key and check state before acting.
- **Failed jobs** stay in a failed set (dead letter) for inspection. Log and alert on them; never drop silently.
- Set `removeOnComplete` / `removeOnFail` limits so Redis does not fill up.
- Set **concurrency** per processor based on the external service's limits.
- Set **job timeouts**. A stuck job must fail, not hang forever.
- Use **rate limiters on queues** for external APIs with quotas (email providers, AI later).
- **Graceful shutdown:** workers finish or release active jobs on SIGTERM.

### Events → queues
- Domain events (`@nestjs/event-emitter`) decouple modules in-process.
- If a listener does slow work, it **enqueues a job** instead of doing the work itself.
- **(later)** If events must be reliable across crashes, use the **transactional outbox** pattern: write the event to an `outbox` table in the same DB transaction, and a worker publishes it.

---

## 4. Rate Limiting

Security rules for rate limiting are in `security.md` §8. This section covers scale.

- Use `@nestjs/throttler` with **Redis storage** (e.g. `@nest-lab/throttler-storage-redis`) so limits are shared across all API instances. In-memory throttling breaks when there is more than one instance.
- Layered limits:
  - **Global default** per IP (e.g. 100 requests / minute).
  - **Per user** for authenticated routes (key by user ID, not only IP).
  - **Strict limits** on auth, password reset, signup, uploads, messaging, search, exports.
  - **(later)** Limits on AI endpoints, by cost as well as count.
- Return `429 Too Many Requests` with a `Retry-After` header.
- Configure `trust proxy` so the real client IP is used behind the load balancer.
- Limits are config values from env, not hardcoded.

---

## 5. Caching (Redis)

### Strategy
- **Cache-aside:** read from cache → on miss, read DB → store in cache with TTL.
- Cache only data that is **read often and changes rarely** (e.g. reference data, public listing pages, dashboard aggregates, settings).
- **Never cache** permission-sensitive data under a shared key. Per-user data must use per-user keys, or not be cached.
- Every cache entry has a **TTL**. No permanent cache keys.

### Invalidation
- Invalidate (delete) the related keys when the data is written. Do it in the service that writes, or in an event listener.
- Prefer short TTLs + explicit invalidation over complex invalidation logic.

### Keys
- Naming convention: `realtia:<env>:<module>:<entity>:<id>[:<variant>]`
- Key builders live in one place per module (no string keys scattered around).

### Implementation
- A single `CacheService` (Adapter pattern) wraps Redis. Business code never calls the Redis client directly.
- Cache failures must **not** break the request: if Redis is down, fall back to the database and log a warning.
- Protect against cache stampede on hot keys (short lock or request coalescing) **(later, if needed)**.

### HTTP / CDN caching
- Public, non-personal responses (e.g. public listing pages, images) use CDN caching (`Cache-Control`, Next.js ISR / revalidation).
- Authenticated responses use `Cache-Control: private, no-store`.
- Images served through the storage provider's CDN with resizing/optimization; use `next/image`.

---

## 6. Scheduled Jobs (Cron)

- Use **BullMQ repeatable jobs** (job schedulers), so a schedule runs **once** across all instances.
- Do not use `@nestjs/schedule` `@Cron()` in the API if more than one instance runs; it would run on every instance. If used, protect with a **distributed lock** (Redis `SET NX PX`).
- Scheduled jobs only enqueue work; processors do the work.
- Long jobs process data in **batches** (e.g. 500 rows at a time with cursor pagination), never load everything into memory.

---

## 7. Database Scalability

### Queries
- Every list endpoint is paginated with a **max page size**.
  - Offset pagination for small admin lists.
  - **Cursor pagination** for large or infinite-scroll lists and for batch jobs.
- Use Prisma `select` to fetch only needed fields.
- **No N+1 queries.** Use `include`, batch loading, or `where: { id: { in: ids } }`.
- Aggregations happen in the DB (`count`, `groupBy`, `aggregate`), not in JavaScript over all rows.
- Search on text fields uses proper indexes (e.g. `pg_trgm` or full-text search), not `LIKE '%x%'` on large tables.

### Indexes
- Index every foreign key and every column used in `where`, `orderBy` or joins.
- Composite indexes for common filter combinations (most selective column first).
- Unique constraints for natural uniqueness (also prevents race-condition duplicates).
- Review slow queries with `EXPLAIN ANALYZE` before adding complexity.

### Connections
- Production uses Neon's **pooled connection** (`DATABASE_URL`) for the app; `DIRECT_URL` only for migrations.
- Set Prisma `connection_limit` per instance so `instances × limit` stays under the pool size.
- API and worker each have their own sensible pool size.

### Writes & transactions
- Keep transactions **short**. No external calls (email, HTTP, AI) inside a DB transaction.
- Use optimistic concurrency (a `version` or `updatedAt` check) where two users may edit the same record.
- Bulk operations use `createMany` / `updateMany` in batches.

### Growth (later)
- Read replicas for heavy reporting.
- Partition or archive very large, append-only tables (activity logs, audit logs, notifications).
- Materialized views or pre-computed tables for heavy dashboards, refreshed by a scheduled job.

---

## 8. Realtime Scaling (Socket.io)

- Use the **Redis adapter** (`@socket.io/redis-adapter`) so events reach users connected to any instance.
- Use **rooms** per user and per conversation. Never broadcast to everyone.
- Sticky sessions at the load balancer, or WebSocket-only transport, so connections are stable.
- Keep socket handlers thin: persist the message, emit to the room, enqueue any slow side effects.
- Presence / online status is stored in Redis with TTL, not in instance memory.
- Clients reconnect with backoff and re-sync missed data from the API.

---

## 9. API Performance

- Enable **compression** (gzip/brotli) at the proxy or in NestJS.
- Request body size limits and response size limits (pagination).
- **Timeouts** on every outgoing HTTP call, with retries and backoff only where the call is idempotent.
- **Circuit breaker** around unreliable external services **(later, if needed)** so one failing provider does not take down the API.
- Avoid heavy CPU work in the request (image processing, PDF generation, large exports). Send it to the worker.
- Return `202 Accepted` + a job ID for long operations; the client polls or receives a socket event when done.

---

## 10. Frontend Scalability (Next.js)

- Static and ISR pages for public content; dynamic rendering only where needed.
- TanStack Query for caching server state and avoiding duplicate requests.
- Lazy-load heavy components (`next/dynamic`), charts and calendars.
- Infinite scroll / pagination on lists. Never render thousands of rows (use virtualization if needed).
- Debounce search inputs.
- Optimize images with `next/image` and the storage CDN.
- Keep the client bundle small; check with the bundle analyzer.

---

## 11. Resilience & Operations

- **Health checks:** `/health/live` (process up) and `/health/ready` (DB + Redis reachable) via `@nestjs/terminus`.
- **Graceful shutdown:** `app.enableShutdownHooks()`; close DB, Redis and queue connections cleanly on SIGTERM.
- Degrade gracefully: if Redis or an external service is down, core reads/writes still work where possible.
- **Observability:**
  - Structured JSON logs with a **request ID / correlation ID** passed from API to jobs.
  - Metrics: request latency, error rate, queue length, failed jobs, DB query time.
  - **(later)** Error tracking (e.g. Sentry) and tracing (OpenTelemetry).
- Queue dashboard (e.g. Bull Board) for development; protected by admin auth if enabled in production.

---

## 12. Future AI Service (when added)

- NestJS **never calls the AI service synchronously for slow tasks**. It enqueues a job; the worker calls the AI service and stores the result.
- Fast, small AI calls may be synchronous with a strict timeout and fallback.
- Queue-level rate limits and concurrency match AI provider quotas.
- Cache AI results where inputs are the same (e.g. embeddings for unchanged records).
- The AI service is stateless and scales independently.

---

## 13. Folder Additions

```
apps/api/src/
├── queues/                  # queue names, shared job types, BullMQ config
├── modules/<feature>/
│   └── processors/          # job processors for this feature (run in worker)
├── common/cache/            # CacheService (Redis adapter), key builders
├── common/redis/            # Redis connection module
├── health/                  # health checks
├── main.ts                  # API entry point
└── worker.ts                # Worker entry point (queues only, no HTTP)
```

`docker-compose.yml` includes `postgres` and `redis` (pinned versions, localhost only).

---

## 14. Scalability Checklist (every task)

- [ ] No state stored in API process memory.
- [ ] Slow / external work is in a queue job, not in the request.
- [ ] Jobs are idempotent, typed, retried with backoff, and pass IDs not objects.
- [ ] Rate limiting uses the shared Redis store.
- [ ] Lists are paginated with a max page size; cursor pagination for large data.
- [ ] Queries use `select`, have indexes, and have no N+1.
- [ ] No external calls inside DB transactions.
- [ ] Cached data has a TTL, a clear key, and invalidation on write; no shared cache for per-user data.
- [ ] Scheduled jobs run once across instances.
- [ ] Socket events go through rooms and the Redis adapter.
- [ ] Timeouts and limits are set on every external call.
- [ ] Nothing built "for scale" that the current task does not need.