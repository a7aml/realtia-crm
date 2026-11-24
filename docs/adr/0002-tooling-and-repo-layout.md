# 0002. Tooling and repo layout

- Status: accepted
- Date: 2026-11-24

## Context

Each app must stay independent (own `package.json`, lock file, env). The rules require ESLint + Prettier, Husky + lint-staged, and CI on every PR.

## Decision

- **npm per app, no workspaces.** `apps/api` and `apps/web` each have their own lock file. The root `package.json` holds repo tooling only (Husky, lint-staged, `npm run setup`).
- **ESLint in the API.** The NestJS 12 scaffold ships oxlint; it was replaced with ESLint + typescript-eslint (type-checked) to follow the rules. `no-console` and `no-explicit-any` are errors in both apps.
- **Pre-commit:** Husky runs lint-staged. Each app has its own `lint-staged.config.mjs`, so tasks run from inside the app with that app's Prettier and ESLint versions and config.
- **CI (GitHub Actions):** per app: `npm ci` → audit (high+) → format check → lint → type-check → tests → build.
- **Removed from the NestJS scaffold:** `@nestjs/observe` (third-party telemetry) and `@nestjs/mau` (Nest hosting): outside the stack.
- **Auth library:** the first-party `@nestjs/authentication` / `@nestjs/authorization` were not kept. Auth will be built with `@nestjs/jwt`, `JwtAuthGuard`, `RolesGuard` and `@Roles()` as the security rules specify, when auth is defined.

## Consequences

- typescript-eslint supports TypeScript `<6.1`; the API is on TypeScript 6.0. Check compatibility before upgrading TypeScript.
