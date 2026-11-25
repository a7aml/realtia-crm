# 0004. Database baseline

- Status: accepted
- Date: 2026-11-25

## Context

The schema in `docs/database_rules.md` §4 was implemented as written, with three migrations and an idempotent seed. A few points needed a decision.

## Decision

- **Custom indexes created with plain `CREATE INDEX`.** §5.5 shows them with `CONCURRENTLY`, which would require one migration file per index. They were created while every table was empty, so nothing could be locked. Any index added later to an existing table uses `CONCURRENTLY` in its own migration (§5.7). Approved by the owner.
- **`properties_title_trgm_idx` is also declared in `schema.prisma`** (`ops: raw("gin_trgm_ops")`). Prisma can see this index (plain column, GIN) and would otherwise generate a `DROP INDEX` in the next migration. The expression and partial indexes are invisible to Prisma and need no declaration. This is the one addition to the §4 schema.
- **Password hashing:** `argon2` (argon2id, 19 MiB memory, 2 iterations, parallelism 1: the OWASP minimum) in `src/common/security/password-hasher.ts`. The seed uses it, so demo hashes match the app (§7).
- **Seed safety:** the seed truncates every app table, so it refuses to run when `NODE_ENV=production` or when `DIRECT_URL` points to a non-local host.
- **Demo data locale:** Singapore (`SGD`, `SG`), placeholder image URLs on `cdn.example.com`, emails on reserved domains (`.test`, `example.com`).

## Consequences

- Rules the schema cannot express (role checks on portal links, `dealType` = `listingType`, the stage state machine) must be enforced in services when those features are built.
- Index effectiveness (§5.6) needs a performance seed with realistic volume; the demo seed is too small for `EXPLAIN ANALYZE` to be meaningful.
