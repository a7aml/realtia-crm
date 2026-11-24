# 0001. Prisma 7, pinned

- Status: accepted
- Date: 2026-11-24

## Context

The npm `latest` tag of `prisma` points to a Prisma 8 release candidate, while `@prisma/client` latest is 7.10.1. Mixing them is unsupported, and an RC is not a base for production.

## Decision

- Pin `prisma`, `@prisma/client` and `@prisma/adapter-pg` to exactly `7.10.1`.
- Prisma 7 layout: `prisma.config.ts` holds the CLI connection (`DIRECT_URL`); the app connects with `DATABASE_URL` through the `pg` driver adapter in `PrismaService`.
- Client is generated as ESM into `src/generated/prisma` (git-ignored, generated on `postinstall`).
- npm `overrides` pins `effect` to `3.22.5`: the version Prisma's config loader pulls in (3.20.0) has a high-severity ReDoS advisory.

- `prisma.config.ts` loads `.env` with Node's built-in `process.loadEnvFile()` (no `dotenv` dependency) and reads `DIRECT_URL` without `env()`. `env()` throws when the variable is missing, which would break `prisma generate` in `postinstall`/CI where no database URL is set. This differs from the example in `docs/database_rules.md` §1 for that reason.
- No `seed` entry in `prisma.config.ts` and no `db:seed` script yet: they are added with the first models and `prisma/seed.ts`.

## Consequences

- Upgrading to Prisma 8 is a deliberate, separate change (new ADR) once it is stable.
- Remove the `effect` override once Prisma ships a patched version.
