# Engineering Principles & Design Patterns

These rules apply to all code in this repo. The goal is clean, engineered, maintainable code with no spaghetti and no unnecessary code.

**If a rule here is broken, the code must be fixed before the task is considered done.**

---

## 1. Core Principles

### SOLID
- **S. Single Responsibility:** each class, function and file does one thing. If you need "and" to describe it, split it.
- **O. Open/Closed:** extend behavior by adding new code (new class, new strategy), not by editing working code with more `if/else`.
- **L. Liskov Substitution:** implementations of an interface must be swappable without breaking callers.
- **I. Interface Segregation:** small, focused interfaces. No giant "do everything" interfaces.
- **D. Dependency Inversion:** depend on interfaces/abstractions, not concrete classes. Use NestJS dependency injection.

### KISS. Keep It Simple
- Pick the simplest solution that solves the real problem.
- No clever tricks. Code is read far more than it is written.

### YAGNI. You Aren't Gonna Need It
- Do not build features, options, abstractions or config "for the future."
- Build only what the current task needs.

### DRY. Don't Repeat Yourself (with care)
- Extract logic repeated **3 or more times** into a shared function/module.
- Do not force-merge code that only looks similar but has different reasons to change. Wrong abstraction is worse than duplication.

### Separation of Concerns
- HTTP, business logic, data access, and presentation live in different layers. Never mix them.

### Composition over Inheritance
- Prefer injecting/combining small pieces over deep class hierarchies. Max one level of inheritance unless justified.

### Fail Fast
- Validate input at the edges (DTOs, forms). Throw clear errors early. Never silently ignore errors.

---

## 2. Backend Architecture (NestJS)

### Layered architecture. Strict direction

```
Controller  →  Service  →  Repository  →  Prisma / Database
```

| Layer | Does | Never does |
|---|---|---|
| **Controller** | Receives HTTP request, validates DTO, calls service, returns response | Business logic, database calls |
| **Service** | Business logic, orchestration, rules | Know about HTTP (`req`, `res`), call Prisma directly |
| **Repository** | Database access only (Prisma queries) | Business logic |

- Dependencies point **down only**. A repository never calls a service. A service never imports a controller.
- Services may call other services through their **public** methods only. Never another module's repository.

### Module structure (feature-based)

Each feature is a self-contained NestJS module:

```
apps/api/src/
├── modules/
│   └── <feature>/
│       ├── <feature>.module.ts
│       ├── <feature>.controller.ts
│       ├── <feature>.service.ts
│       ├── <feature>.repository.ts
│       ├── dto/
│       │   ├── create-<feature>.dto.ts
│       │   └── update-<feature>.dto.ts
│       ├── entities/          # response/domain types
│       ├── interfaces/
│       └── <feature>.service.spec.ts
├── common/                    # shared across modules
│   ├── guards/
│   ├── decorators/
│   ├── filters/
│   ├── interceptors/
│   ├── pipes/
│   └── utils/
├── config/                    # typed config, env validation
├── prisma/                    # PrismaService
└── main.ts
```

- Organize by **feature**, not by type. No global `controllers/` or `services/` folders.
- A module exports only what other modules need.
- No circular dependencies between modules. If two modules need each other, extract the shared part or use events.

---

## 3. Design Patterns to Use

Use a pattern only when it solves a real problem. Do not add patterns for decoration.

| Pattern | Where / When |
|---|---|
| **Dependency Injection** | Everywhere in NestJS. Never `new` a service manually. |
| **Repository** | All database access goes through a repository class per feature. |
| **DTO** | Every request body/query has a DTO with `class-validator` rules. Every response has a defined shape. Never return raw Prisma models with sensitive fields. |
| **Adapter** | Wrap every external service (file storage, email, payment, future AI service) behind an interface. Example: `StorageService` interface with `CloudinaryStorageAdapter`. Swapping providers must not touch business code. |
| **Strategy** | When behavior varies by type (e.g. different rules per role or per category). Replace long `if/else` or `switch` chains on type. |
| **Factory** | When creating objects needs logic or depends on type/config. |
| **Guard / Decorator** | Auth and permissions: `@Roles()`, `JwtAuthGuard`, `RolesGuard`. Never check roles by hand inside controllers. |
| **Interceptor** | Cross-cutting: response formatting, logging, timing. |
| **Exception Filter** | One global filter for consistent error responses. |
| **Observer / Events** | Side effects (notifications, logs, emails) via `@nestjs/event-emitter`. The main flow emits an event; listeners react. Keeps services decoupled. |
| **State Machine** | Any entity with stages/status transitions. Define allowed transitions in one place. Never change status freely from anywhere. |
| **Unit of Work / Transaction** | Multi-step writes that must succeed or fail together use `prisma.$transaction`. |

---

## 4. Anti-Patterns. Forbidden

- ❌ **God classes/services**: one service doing everything. Split by responsibility.
- ❌ **Business logic in controllers** or React components.
- ❌ **Prisma calls outside repositories.**
- ❌ **Long `if/else` or `switch` on type**: use Strategy or a map.
- ❌ **Magic strings/numbers**: use enums and named constants.
- ❌ **Deep nesting**: max 3 levels. Use early returns / guard clauses.
- ❌ **Dead code, commented-out code, unused imports/variables/files.** Delete them. Git remembers.
- ❌ **Copy-paste code** across modules.
- ❌ **`any` type.** Use proper types, `unknown`, or generics.
- ❌ **Swallowed errors**: empty `catch` blocks or `catch` that only logs and continues wrongly.
- ❌ **Hardcoded config, URLs or secrets.** Use typed config from env.
- ❌ **Premature abstraction**: interfaces with a single implementation and no external dependency behind them, generic "base" classes for 1–2 uses.
- ❌ **Over-fetching**: never `findMany` without `select`/pagination on large tables. Avoid N+1 queries; use `include` / batching.
- ❌ **Mutating function arguments.**

---

## 5. Code-Level Rules

### Functions
- One function = one job.
- Aim for **≤ 30 lines**. If longer, extract helpers.
- **≤ 3 parameters.** More? Pass an object with a typed interface.
- Pure functions where possible: same input, same output, no hidden side effects.

### Files
- Aim for **≤ 300 lines** per file. Larger means it has too many responsibilities.
- One class/component per file.

### Naming
- Names explain intent. No abbreviations (`usr`, `tmp`, `data2`).
- Classes: `PascalCase`. Functions/variables: `camelCase`. Constants: `UPPER_SNAKE_CASE`. Files: `kebab-case`.
- Booleans start with `is`, `has`, `can`, `should`.
- Functions start with a verb: `createX`, `findX`, `calculateX`.

### Types
- `strict: true` in every `tsconfig`.
- Use enums / union types for fixed sets of values.
- Share types between frontend and backend where possible (shared package or generated types). Do not redefine the same type twice.

### Comments
- Code should explain **what**. Comments explain **why**.
- No comments that repeat the code.

### Errors
- Use NestJS built-in exceptions (`NotFoundException`, `ForbiddenException`, etc.) or custom domain exceptions.
- All errors return a consistent shape via the global exception filter.
- Never leak stack traces, SQL or internal details to the client.

### Validation
- Backend: `ValidationPipe` globally with `whitelist: true` and `forbidNonWhitelisted: true`.
- Frontend: validate forms with `zod` + `react-hook-form`. Backend validation is still required; never trust the client.

### Config
- All env vars validated at startup (e.g. with `zod` or `@nestjs/config` schema). App fails to start if config is invalid.

---

## 6. Database Rules (Prisma)

- Schema changes only through Prisma migrations. Never edit the database by hand.
- Every table has `id`, `createdAt`, `updatedAt`.
- Use enums for status/type fields.
- Add indexes for foreign keys and frequently filtered columns.
- Use soft delete (`deletedAt`) only where history matters; decide per entity, not everywhere by default.
- Multi-step writes use transactions.
- All list endpoints are paginated.

---

## 7. Frontend Architecture (Next.js)

### Structure (feature-based)

```
apps/web/src/
├── app/                      # routes only (thin pages)
├── features/
│   └── <feature>/
│       ├── components/
│       ├── hooks/
│       ├── api/              # API calls for this feature
│       ├── schemas/          # zod schemas
│       └── types.ts
├── components/
│   └── ui/                   # shadcn/ui + shared generic components
├── lib/                      # api client, utils, constants
├── hooks/                    # shared hooks
└── providers/
```

### Rules
- **Pages are thin**: they compose feature components; no logic or fetching code inline.
- **Components render UI.** Logic goes into custom hooks. Data fetching goes into the feature's `api/` layer.
- One central API client (`lib/api-client.ts`) handles base URL, auth token and errors. No raw `fetch` scattered in components.
- Use **TanStack Query** for server state (caching, loading, errors). Do not store server data in global state.
- Keep components small (aim ≤ 150 lines). Split when they grow.
- Props are typed. No prop drilling deeper than 2 levels; use composition or context.
- Prefer Server Components by default; use `"use client"` only when needed (state, effects, events).
- Reuse shadcn/ui components. Do not build a new button/input/modal when one exists.

---

## 8. Testing

- Unit tests for services (business logic) with mocked repositories.
- E2E tests for critical API flows (auth, permissions).
- Test file sits next to the code: `<name>.spec.ts`.
- Test behavior, not implementation details.
- New business logic ships with tests.

---

## 9. Git & Workflow

- Small, focused commits. One logical change per commit.
- Commit messages follow **Conventional Commits**: `feat:`, `fix:`, `refactor:`, `chore:`, `docs:`, `test:`.
- Branch per feature: `feat/<name>`, `fix/<name>`.
- Lint and format must pass before commit (ESLint + Prettier, with Husky + lint-staged).
- No commented-out code, `console.log` or debug leftovers in commits. Use the NestJS `Logger`.

---

## 10. Definition of Done. Checklist

Before a task is finished, confirm:

- [ ] Follows the layer rules (controller → service → repository).
- [ ] No business logic in controllers or components.
- [ ] No `any`, no magic strings, no dead or commented-out code.
- [ ] Inputs validated with DTOs / zod.
- [ ] Errors handled and consistent.
- [ ] No duplicated logic; no unnecessary abstraction.
- [ ] Functions and files within size limits (or justified).
- [ ] Types are strict and shared where possible.
- [ ] Tests added for new logic.
- [ ] Lint, format and type-check pass.
- [ ] Only code the task needs. Nothing extra "for later."