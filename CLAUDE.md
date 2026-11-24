# CLAUDE.md

This file gives Claude Code context for working in this repository.

## Project

**Realtia** is an AI-powered CRM for real estate.

- Repository: https://github.com/a7aml/realtia-crm
- The core system is built first **without AI**. An AI service will be added later as a separate Python service.

> Business logic, entities and features are NOT defined here yet. They will be added as separate `.md` files in `docs/`. Do not invent business rules, entities or features. Ask if something is unclear.

## Tech Stack

### Frontend (`apps/web`)
- Next.js (App Router) + React
- TypeScript
- Tailwind CSS
- shadcn/ui

### Backend (`apps/api`)
- NestJS + TypeScript
- Prisma ORM
- JWT authentication + role guards
- Socket.io (realtime)

### Database
- PostgreSQL
- **Local:** PostgreSQL in Docker (docker-compose)
- **Production:** Neon (serverless Postgres)
- The database URL is always read from environment variables. Never hardcode it.

### File Storage
- Cloudinary or AWS S3 (to be decided)

### AI Service (later, not now) (`apps/ai`)
- Python + FastAPI
- A separate service called by the NestJS backend
- Do not build it until told to.

### Deployment
- Frontend: Vercel
- Backend: Railway or Render
- Database: Neon

## Folder Structure (Monorepo)

```
realtia-crm/
├── apps/
│   ├── web/                 # Next.js frontend
│   ├── api/                 # NestJS backend
│   │   └── prisma/          # Prisma schema, migrations, seed
│   └── ai/                  # FastAPI AI service (later)
├── docs/                    # Project documentation (.md files)
│   └── rules/               # Rules and conventions given by the owner
├── docker-compose.yml       # Local PostgreSQL (and other local services)
├── .gitignore
├── .env.example             # Example env vars (no real secrets)
├── README.md
└── CLAUDE.md
```

## Docs and Rules

- Create a `docs/` folder at the repo root for all project `.md` files.
- Create a `docs/rules/` folder for rules and conventions. The project owner will provide these files.
- **Before starting any task, read every file in `docs/` and `docs/rules/`.** Follow them.
- If a rule in `docs/rules/` conflicts with this file, the rule in `docs/rules/` wins.
- Do not edit files in `docs/rules/` unless asked.

## Database Setup Notes

- Prisma datasource uses both `DATABASE_URL` (pooled, for the app) and `DIRECT_URL` (direct, for migrations).
- Locally, both point to the Docker Postgres.
- Use `prisma migrate dev` locally only. Use `prisma migrate deploy` in production.
- Match the Docker Postgres version to the Neon Postgres version.
- Keep a seed script (`apps/api/prisma/seed.ts`) for demo data.

## General Rules

- Use TypeScript everywhere (frontend and backend). No `any` unless there is no other option.
- Never commit secrets. `.env` files are git-ignored; keep `.env.example` updated with fake values.
- Commit lock files and Prisma migrations.
- Keep each app independent: its own `package.json`, config and env file.
- Do not add libraries outside this stack without asking first.
- Do not add business logic until it is defined in `docs/`.

## Git & Authorship

- The repo owner is the only author. Never add "Co-Authored-By", "Generated with Claude Code", "Claude-Session", or any Claude/Anthropic/AI mention to commits, PRs, code, comments or docs.
- All commits use the owner's git name and email from `git config user.name` / `git config user.email`.
