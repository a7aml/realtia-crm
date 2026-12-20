# realtia-crm

The AI-powered CRM for real estate.

## Stack

| Path | What |
| --- | --- |
| `apps/web` | Next.js 16 (App Router), TypeScript, Tailwind CSS, shadcn/ui |
| `apps/api` | NestJS 12, Prisma 7, PostgreSQL, pino logging, Socket.io |
| `apps/ai` | FastAPI AI service for the agent assistant (internal; see `apps/ai/README.md`) |
| `docs/` | Rules, architecture, error catalog, ADRs, runbooks |

Each app is independent: its own `package.json`, lock file and env file. The root `package.json` holds repo tooling only (git hooks, setup).

Hosting: web on Vercel, API on Railway, database on Neon.

## Requirements

- Node.js 24 (`.nvmrc`), npm
- Docker (local PostgreSQL and Redis)

## Getting started

```bash
npm run setup          # creates missing env files from the examples, installs root + api + web
npm run services:up    # starts Postgres 17 and Redis on 127.0.0.1

cd apps/api && npm run start:dev   # http://localhost:3001  (Swagger: /docs)
cd apps/api && npm run start:worker  # background jobs (queues), no HTTP
cd apps/web && npm run dev         # http://localhost:3000
```

`npm run services:down` stops the containers (data is kept in Docker volumes).

Photo uploads need a Cloudinary account: put its cloud name, API key and secret in `apps/api/.env` (`CLOUDINARY_*`). With the placeholder values the app and the tests run, but uploads fail. Why it works this way: [ADR 0008](docs/adr/0008-file-storage-and-queue.md).

## Environment variables

Every variable is listed with a description in the example files:

| File | Used by |
| --- | --- |
| `.env.example` → `.env` | `docker-compose.yml` |
| `apps/api/.env.example` → `apps/api/.env` | API (validated at startup; the app will not start on invalid values) |
| `apps/web/.env.example` → `apps/web/.env.local` | Web (`NEXT_PUBLIC_*` only, never secrets) |

## Scripts (run inside each app)

| Script | api | web |
| --- | --- | --- |
| Dev server | `npm run start:dev` | `npm run dev` |
| Worker (queues) | `npm run start:worker` (prod: `npm run start:worker:prod`) | — |
| Lint / format | `npm run lint`, `npm run format` | `npm run lint`, `npm run format` |
| Type-check | `npm run typecheck` | `npm run typecheck` |
| Tests | `npm test`, `npm run test:e2e` | — |
| Build | `npm run build` | `npm run build` |

A pre-commit hook (Husky + lint-staged) formats and lints staged files. CI runs audit, format check, lint, type-check, tests and build for both apps on every PR.

## Authentication (local)

- Open http://localhost:3000, choose **Create account** (Client or Owner). The account works immediately: there is no email confirmation ([ADR 0006](docs/adr/0006-no-email-verification.md)).
- Admin accounts are never created through sign-up. Create one with `npm run admin:create` (in `apps/api`), then sign in at http://localhost:3000/admin/sign-in (not linked anywhere). The demo seed already has `admin@realtia.test`. Admins create agent accounts at `/admin/agents`; the agent signs in with the one-time temporary password and must choose a new one ([ADR 0007](docs/adr/0007-admin-dashboard-and-agents.md)).
- The web app forwards `/api/*` to the API (`API_ORIGIN` in `apps/web/.env.local`), so the browser only talks to port 3000.
- How it works and why: [docs/adr/0005-authentication.md](docs/adr/0005-authentication.md) and [0006](docs/adr/0006-no-email-verification.md).

## API basics

- `GET /health/live`: process is up. `GET /health/ready`: database and Redis reachable.
- All other routes are under `/api` and require sign-in unless marked public.
- Every response carries `X-Request-Id`; every error uses one JSON shape (see [docs/errors.md](docs/errors.md)).

## Database

- Local: PostgreSQL 17 in Docker. Production: Neon. Rules: [docs/database_rules.md](docs/database_rules.md).
- `DATABASE_URL` (pooled) is used by the app, `DIRECT_URL` (direct) by the Prisma CLI (migrations, seed).
- Schema: `apps/api/prisma/schema.prisma`. Every schema change ships with a migration in the same commit.

First-time setup (from `apps/api`, after `npm run services:up`):

```bash
npm run db:migrate   # apply all migrations to the local database
npm run db:seed      # wipe local data and load demo data (safe to re-run)
```

| Script (in `apps/api`) | What it does | Where |
| --- | --- | --- |
| `npm run db:migrate` | Create/apply migrations (`prisma migrate dev`) | Local only |
| `npm run db:deploy` | Apply pending migrations (`prisma migrate deploy`) | Production release step |
| `npm run db:seed` | Load demo data. Refuses to run in production or against a non-local host | Local only |
| `npm run db:reset` | Drop, re-migrate and re-seed the local database | Local only |
| `npm run db:status` | Show migration status | Anywhere |
| `npm run db:studio` | Browse data in Prisma Studio | Local |

**Port already in use?** If another PostgreSQL already listens on 5432, set `POSTGRES_PORT=5433` in the root `.env` and use port 5433 in `apps/api/.env` (`DATABASE_URL`, `DIRECT_URL`). Same for Redis: `REDIS_PORT=6380` in the root `.env` and `REDIS_URL=redis://localhost:6380` in `apps/api/.env`.

**Tests:** `npm run test:e2e` (in `apps/api`) needs Postgres and Redis running. It uses a separate `<db>_test` database, created and migrated automatically, so demo data is never touched.

### Demo accounts (local only)

All demo accounts use the password `Realtia-demo-2026!` (defined in `apps/api/prisma/seed/demo-accounts.ts`).

| Role | Email |
| --- | --- |
| Admin | `admin@realtia.test` |
| Agent | `sarah.lim@realtia.test`, `daniel.tan@realtia.test`, `aisha.rahman@realtia.test`, `marcus.ng@realtia.test`, `priya.raman@realtia.test` |
| Agent (suspended: sign-in is refused) | `jason.teo@realtia.test` |
| Client (portal) | `client@realtia.test` |
| Owner (portal) | `owner@realtia.test` |

The seed also creates owners, 15 properties with placeholder photos (static files in `apps/web/public/demo/properties/`), clients with preferences, viewings, one deal in every pipeline stage (with stage history, offers including a counter-offer chain, contracts and a commission), activities, tasks, chats and notifications.

For the admin dashboard it adds 12 months of history per agent, built from a fixed random seed so every run is identical: clients from every lead source, listings, deals in every stage with won and lost deals spread over the months, commissions that are pending, approved or paid depending on their age, and audit-log entries for the admin's actions on agent accounts.

## Docs

Start with [CLAUDE.md](CLAUDE.md) and the rule files in [docs/](docs/). Architecture: [docs/architecture.md](docs/architecture.md). Decisions: [docs/adr/](docs/adr/).
