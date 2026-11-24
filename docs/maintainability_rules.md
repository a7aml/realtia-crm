# Maintainability, Logging & Debugging

When something breaks, we must be able to answer **what failed, where, for whom, and why** in minutes, then fix it safely.
This file defines logging, error handling, monitoring, documentation and workflows that keep the system easy to understand, debug and change.

Related rules: `engineering-principles.md` (code structure), `security.md` (what never to log), `scalability.md` (health checks, queues).

---

## 0. Golden Rules

1. **Every request and job is traceable** end to end with one ID.
2. **Every error is logged once, with context**, and reported to error tracking.
3. **Errors have codes.** A code points straight to the cause and the fix.
4. **Logs are structured JSON**, never free-text `console.log`.
5. **Any developer can run the project locally in one command** and reproduce a bug.
6. **Every change is reversible:** code, config and database.
7. **If it is not documented, it does not exist.**

---

## 1. Logging

### Library
- Backend (API + worker): **`nestjs-pino`** (structured JSON, fast). Pretty-printed in development, JSON in production.
- Use the injected logger only. **No `console.log`** anywhere (enforced by ESLint `no-console`).
- Frontend: no logging of user data to the browser console in production. Client errors go to error tracking (§4).

### Log levels

| Level | Use for |
|---|---|
| `fatal` | App cannot continue (failed startup, lost DB on boot) |
| `error` | A request/job failed and needs attention |
| `warn` | Something unexpected but handled (retry, fallback, cache down, slow query) |
| `info` | Important business/system events (user registered, job completed, deployment started) |
| `debug` | Detailed flow for debugging (disabled in production by default) |
| `trace` | Very detailed internals (local only) |

- Log level is set by env var (`LOG_LEVEL`). Production default: `info`.

### Every log line includes
- `timestamp`, `level`, `service` (`api` / `worker` / `ai`), `env`, `version` (git commit SHA)
- `requestId` / `correlationId`
- `userId` and `role` when authenticated (IDs only, no personal data)
- `module` / `context` (e.g. `PropertiesService`)
- `msg`: short, fixed message (e.g. `"Offer created"`) + structured fields (`{ offerId, dealId }`)

Good:
```ts
this.logger.info({ offerId, dealId }, 'Offer created');
```
Bad:
```ts
console.log('created offer ' + JSON.stringify(offer));
```

### Rules
- Message text is **constant**; variable data goes in fields. This makes logs searchable and groupable.
- Log at **boundaries**: incoming request (method, route, status, duration), outgoing external calls (service, duration, status), job start/finish/fail.
- Do not log inside tight loops. Log a summary instead.
- **Redact automatically** (pino `redact`): passwords, tokens, cookies, `authorization` headers, ID numbers, emails/phones where not needed. See `security.md` §12.
- Never log full request/response bodies in production.
- Log **slow queries** (above a threshold, e.g. 500 ms) and **slow requests** as `warn`.

### Log storage
- Production logs go to a log platform (e.g. Better Stack, Axiom, Grafana Loki, or the hosting provider's logs) with search and retention (e.g. 14–30 days).
- **Audit logs** (who did what to sensitive records) are a separate, append-only **database table**, not application logs. See `security.md` §13.

---

## 2. Correlation IDs (Tracing a Request)

- Every incoming HTTP request gets a `requestId` (use the incoming `X-Request-Id` header if present, else generate a UUID).
- Return it in the response header `X-Request-Id` and in every error response body.
- Store it in request context (`nestjs-cls` / AsyncLocalStorage) so every log line includes it automatically, without passing it by hand.
- **Pass it into every queue job** (`job.data.meta.correlationId`) and into calls to other services (header `X-Request-Id`). Worker and AI service logs use the same ID.
- Result: search one ID and see the full story: request → service → DB → queue → worker → external service.
- Users who report a bug can share the `requestId` shown in the error message in the UI.

---

## 3. Error Handling

### One consistent error response
Every API error returns the same shape via a **global exception filter**:

```json
{
  "statusCode": 404,
  "code": "PROPERTY_NOT_FOUND",
  "message": "Property not found",
  "requestId": "b3f1c2...",
  "timestamp": "2026-11-24T09:30:00.000Z",
  "details": []
}
```

- `details` holds validation errors (field + message). Empty otherwise.
- No stack traces, SQL or internals in production responses (`security.md` §13).

### Error codes
- Every known error has a **unique, stable code**: `UPPER_SNAKE_CASE`, prefixed by module (e.g. `AUTH_INVALID_CREDENTIALS`, `PROPERTY_NOT_FOUND`).
- Codes live in one **error catalog** per module (`<feature>/errors.ts`) and are documented in `docs/errors.md` with: meaning, likely cause, how to fix.
- Custom domain exceptions extend a base `AppException(code, message, status, details?)`.
- The frontend maps `code` → user-friendly message. It never parses the `message` text.

### Where errors are handled
- **Throw** at the place the problem is detected, with a clear code.
- **Catch** only when you can do something useful (retry, fallback, add context, convert to a domain error). Otherwise let it bubble up to the global filter.
- **Log once:** the global filter (or job failure handler) logs the error. Do not log-and-rethrow at every layer.
- Expected errors (4xx: validation, not found, forbidden) → log as `warn` or `info`, **not** sent to error tracking as bugs.
- Unexpected errors (5xx, unknown) → log as `error` with stack trace, and report to error tracking.
- Wrap third-party errors (Prisma, storage, email) into domain errors with context. Example: Prisma `P2002` (unique violation) → `409 <ENTITY>_ALREADY_EXISTS`.
- Never swallow errors. Never `catch {}` empty.

### Frontend errors
- Every route has an `error.tsx` boundary and a `not-found.tsx`.
- Show a friendly message + the `requestId` + a retry action.
- TanStack Query handles retries for safe requests; mutations show clear error states.

---

## 4. Error Tracking & Alerts

- Use **Sentry** (or similar) in **API, worker and web**.
  - Attach `requestId`, `userId`, `role`, release version and environment to every event.
  - Upload **source maps** to Sentry on deploy (do not serve them publicly).
  - Scrub sensitive data before sending (`beforeSend`).
- **Releases** are tagged with the git commit SHA, so every error links to the exact code version.
- **Alerts** (email/Slack/Discord) for:
  - New error types / error spikes
  - API error rate or latency above threshold
  - Health check failures
  - Failed jobs piling up / queue backlog growing
  - Database or Redis connection failures

---

## 5. Health, Metrics & Monitoring

- Health endpoints (`scalability.md` §11): `/health/live` and `/health/ready` (checks DB + Redis).
- **Uptime monitoring** on the public site and API health endpoint (e.g. Better Stack, UptimeRobot).
- Key metrics to watch:
  - Requests: rate, error rate (4xx/5xx), latency (p50/p95/p99)
  - DB: slow queries, connection pool usage
  - Queues: waiting, active, failed, delayed jobs; processing time
  - Redis: memory, connection errors
- Queue dashboard (Bull Board) protected by admin auth.
- **(later)** OpenTelemetry tracing + Prometheus/Grafana dashboards.

---

## 6. Debugging Workflow (When Something Fails)

1. **Get the `requestId`** (from the user, the UI error, Sentry or the alert).
2. **Search logs** by `requestId` → see the full flow across API, worker and services.
3. **Open Sentry** for the stack trace, release version and user context.
4. **Look up the error code** in `docs/errors.md` for known causes and fixes.
5. **Reproduce locally** with the seed data (§8) and the same inputs.
6. **Write a failing test** that reproduces the bug.
7. **Fix**, make the test pass, and check the related checklists.
8. **Deploy and verify** the error stops in Sentry/logs.
9. For serious incidents, write a short **postmortem** in `docs/incidents/` (template in §12).

---

## 7. Documentation

```
docs/
├── rules/                 # rules for writing code (this file, security, etc.)
├── architecture.md        # system overview, services, data flow
├── adr/                   # Architecture Decision Records
├── errors.md              # error code catalog
├── runbooks/              # how to handle common operational problems
├── incidents/             # postmortems
└── api/                   # notes on API conventions (Swagger is the source of truth)
```

- **README.md** at root: what the project is, stack, how to run locally, how to test, how to deploy, env vars.
- **Swagger / OpenAPI** generated from NestJS decorators (`@nestjs/swagger`). Every endpoint documents request, response and error codes. Protected or disabled in production (`security.md` §16).
- **ADRs:** every significant technical decision (choice of library, pattern, architecture change) gets a short file in `docs/adr/NNNN-title.md`: context, decision, consequences. So future readers know **why**.
- **Runbooks** for recurring operations: "queue is stuck", "DB migration failed", "rotate a secret", "restore the database".
- **Module README** (optional) for complex modules: responsibilities, main flows, events emitted/consumed.
- Update docs **in the same PR** as the code change.

---

## 8. Reproducible Local Environment

- `docker compose up` starts Postgres + Redis.
- One setup command (e.g. `pnpm setup` or a `Makefile`) installs dependencies, runs migrations and seeds data.
- **Seed script** creates realistic demo data for every role, so any bug can be reproduced quickly.
- `.env.example` lists every variable with a description; the app validates env at startup and prints a clear error listing missing/invalid variables.
- Same Node, Postgres and Redis versions locally, in CI and in production (pin with `.nvmrc` / `engines` and Docker image tags).

---

## 9. Safe Changes & Rollback

### CI (GitHub Actions) on every PR
- Install (frozen lockfile) → lint → type-check → unit tests → e2e tests → build.
- PRs cannot merge if CI fails.

### Database migrations
- Migrations are **small and backward compatible** so the previous app version still works during deploy:
  - Add columns as nullable or with defaults first; backfill; then make required in a later migration.
  - Rename = add new + migrate data + remove old later (**expand → migrate → contract**).
  - Never drop a column/table in the same release that stops using it.
- Review the generated SQL of every migration before merging.
- `prisma migrate deploy` runs as a separate deploy step; a failed migration stops the deploy.
- Test risky migrations on a **Neon branch** (copy of production data) first.

### Deployments
- Every deploy is a tagged version (git SHA / release tag). Keep a `CHANGELOG.md` (generated from Conventional Commits).
- Know how to **roll back** to the previous version on Vercel and Railway/Render (documented in a runbook).
- **(later)** Feature flags for risky features, so they can be turned off without a redeploy.

---

## 10. Code Maintainability

- Follow `engineering-principles.md` (layers, patterns, size limits).
- **Consistency over preference:** same structure, naming and patterns in every module. A developer who knows one module knows them all.
- ESLint + Prettier + strict TypeScript enforced in CI and pre-commit.
- No `TODO` without an issue link: `// TODO(#123): ...`.
- Keep dependencies updated in small, regular steps (Dependabot), not big risky jumps.
- Remove unused code, flags, env vars and dependencies as soon as they are unused.
- Tests document behavior: a new developer should understand a service by reading its spec file.
- Refactor in small, separate PRs (no refactor mixed with feature work).

---

## 11. Folder Additions

```
apps/api/src/
├── common/
│   ├── exceptions/          # AppException base class, global exception filter
│   ├── logger/              # pino config, redaction rules
│   ├── context/             # request context (requestId, user) via CLS
│   └── interceptors/        # request logging, timing
├── modules/<feature>/
│   └── errors.ts            # error codes for this feature
└── health/
```

---

## 12. Postmortem Template (`docs/incidents/YYYY-MM-DD-title.md`)

```md
# <Title>
- Date / duration:
- Impact: who and what was affected
- Detection: how we found out (alert, user, log)
- Root cause:
- Fix: what was changed
- Prevention: tests, alerts, docs or code changes to stop it happening again
- Related: requestIds, Sentry links, PRs
```

Blameless: focus on the system, not the person.

---

## 13. Maintainability Checklist (every task)

- [ ] Uses the injected logger; no `console.log`.
- [ ] Logs are structured, with constant messages and useful fields; no sensitive data.
- [ ] `requestId` flows through requests, jobs and outgoing calls.
- [ ] New errors use `AppException` with a unique code, added to `docs/errors.md`.
- [ ] Errors are logged once; expected errors are not reported as bugs.
- [ ] Swagger docs updated for new/changed endpoints.
- [ ] Migration is backward compatible and reviewed.
- [ ] Seed data updated if new entities were added.
- [ ] Tests added; CI passes.
- [ ] README / docs / ADR updated if behavior, setup or architecture changed.