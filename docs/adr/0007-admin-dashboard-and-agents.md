# 0007. Admin dashboard and agents management

- Status: accepted
- Date: 2026-11-26
- Business rules: [docs/business/admin.md](../business/admin.md)

## Context

Admins create agent accounts, control their access and watch agency figures. Agents never sign up; an admin gives them a first password. The dashboard must stay fast as deals grow, and every admin change must be traceable.

## Decision

- **Temporary passwords.** Create and reset accept a typed password (policy-checked) or generate a 16-character one. It is returned once in the response and never stored in plain text, logged or written to the audit log. The account gets `mustChangePassword = true`; until it is changed, the auth guard allows only `GET /auth/me` and `POST /auth/change-password` (`403 AUTH_PASSWORD_CHANGE_REQUIRED` elsewhere). Changing it ends every other session.
- **Suspend** sets the status and revokes all refresh tokens. The guard reloads the user on every request, so the access token stops working at once too. Data stays with the agent; reassignment is a separate feature.
- **Delete** is allowed only for an agent who never signed in and has no related records; otherwise `AGENT_HAS_HISTORY` (suspend instead).
- **Only agent accounts are managed.** Every agents route loads its target with `role = AGENT`, so an admin cannot edit, suspend or delete themselves or another admin through it. There is no endpoint that changes roles or an admin's status, so "at least one active admin" always holds.
- **Audit log.** Every admin write records the actor, action, entity, before/after snapshots and the request id through `AuditService`.
- **Dashboard maths in the database.** Each section is one or two aggregate queries (`GROUP BY ROLLUP`, `FILTER`, `AT TIME ZONE`); TypeScript only derives ratios and percentage changes. Money totals count only the agency currency (`AGENCY_CURRENCY`, SGD). Indexes back the hot filters: `deals(stage, closedAt)`, `deals(agentId, stage, closedAt)`, `clients(createdAt)`, `commissions(status)`, `commissions(createdAt)`, `audit_logs(createdAt)`, and a trigram index for agent search.
- **Periods** are calendar periods in `AGENCY_TIME_ZONE` (Asia/Singapore). The previous period is the previous calendar period, or the same number of days before a custom range. Custom ranges are limited to 3 years.
- **Cache.** Each section is cached in Redis for 60 seconds, keyed by section and filters. Recent activity is not cached, so an admin sees their own change at once. If Redis fails, the section is computed directly.
- **Snapshot figures.** Pipeline value and active agents describe the present (open deals, current accounts). No history of them is stored, so they have no previous-period comparison.
- **Commissions by period** use the commission's `createdAt` (when it was raised), not its payment date.

## Consequences

- A figure can be up to 60 seconds old after a write; agent changes made in the web app also refetch the dashboard.
- Comparing pipeline value over time needs daily snapshots, a later feature if wanted.
- Agents with records can never be deleted, only suspended. This is intended: the history stays complete.
