# 0009. Record scopes, duplicate guards and audited transactions

- Status: accepted
- Date: 2026-11-26
- Business rules: [docs/business/owners.md](../business/owners.md) §1 (shared by clients, properties and viewings)

## Context

Clients, owners, properties and viewings share one access rule: an agent creates and edits only their own records, an admin reads every record and changes none, and another agent's record must look like it does not exist. Every write is audited. Owners and clients must also be unique by email and phone across the whole agency, even when two agents save at the same moment.

## Decision

- **Record scope.** `AccessService.scopeFor(user)` (in `src/modules/access/`) turns the signed-in user into a `RecordScope`: `{ kind: 'agency' }` for an admin, `{ kind: 'agent', agentProfileId }` for an agent. Repositories put the scope into the `WHERE` clause, so a record outside it is never loaded and the API answers `<ENTITY>_NOT_FOUND` (404), never 403.
- **Writes.** Write routes carry `@Roles(AGENT)`, so an admin gets `403 AUTH_FORBIDDEN` from the role guard. Each module's policy (`<feature>.policy.ts`) repeats the check as a safety net (`writerAgentId(scope)`) and holds the module's data rules.
- **Agent ids in responses.** The API identifies an agent by their **user id** (the id on the agents pages and in the admin's agent filters). The profile id stays internal.
- **Audited transactions.** `TransactionRunner.run()` (Unit of Work) runs a write and its `AuditService.record(..., tx)` row in one transaction, so a change is never saved without its audit row, nor the reverse. Repositories accept the transaction handle (`DbClient`); services never touch Prisma.
- **Duplicates.** Emails are stored lower-case and phones in E.164 (`libphonenumber-js`; numbers without a country code are Singapore numbers). Partial unique indexes on live rows (`WHERE "deletedAt" IS NULL`) are the real guard; the service checks first for a friendly error, and a unique violation from a concurrent save maps to the same `<ENTITY>_DUPLICATE`. The error never names the other record or its agent.
- **Contact rule in the database.** A `CHECK (email IS NOT NULL OR phone IS NOT NULL)` backs the "email or phone" rule.

## Consequences

- One extra indexed lookup per request (the agent's profile id). Cheap; cache it if it ever shows up in traces.
- Prisma does not wrap a migration in a transaction. A custom SQL migration that fails half-way leaves earlier statements applied, so new constraints must hold on the data before they are added (checked locally before every such migration).
- Soft-deleted owners and clients free their email and phone for a new record.
