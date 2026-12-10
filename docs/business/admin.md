# Business Rules: Admin and Agents Management

Source of truth for admin logic. Defined by the project owner (Ahmed). Code that disagrees with this file is wrong; change this file first, then the code.

Status: rules and definitions approved by the owner (2026-11-26).

---

## 1. General

- Roles: `ADMIN`, `AGENT`, `CLIENT`, `OWNER`. This document covers `ADMIN` and `AGENT` accounts only.
- An admin does **not** act as an agent: no `AgentProfile`, cannot own clients, owners, properties or deals, never appears in agent lists or pipelines.
- There must always be at least one `ACTIVE` admin.
- Every admin write action creates an `AuditLog` row: actor, action, entity, before/after, requestId. Passwords are never logged.
- An agent cannot access any admin endpoint. An admin cannot change their own role or suspend themselves.

## 2. Authentication prerequisites

- Login with email and password (argon2id). Access token 15 minutes; rotating refresh token; both in httpOnly cookies. Logout. `GET /auth/me`.
- Global `JwtAuthGuard` + `RolesGuard`, `@Roles()`, `@Public()`.
- Suspended users cannot log in. Suspending revokes all refresh tokens.
- Rate limiting on login.
- **Must change password:** while `mustChangePassword` is true, the user can only change their password and log out. After a successful change, `mustChangePassword` becomes false.

## 3. Agents management

1. **Create agent** (no email invitation for now)
   - Admin enters: first name, last name, email, phone, license number (optional), sale and rental commission rates (each 0–100, 2 decimals; see commissions.md §1).
   - Admin types a temporary password or clicks **Generate** (strong random, 14+ characters). It must pass the password policy (security rules §1).
   - The system creates the `User` (role `AGENT`, status `ACTIVE`, `mustChangePassword = true`) and the `AgentProfile` in **one transaction**.
   - The temporary password is shown to the admin **once** (with a Copy button). It is never stored or logged in plain text.
   - Email is unique (case-insensitive). License number is unique if given.
2. **First login:** if `mustChangePassword` is true, the agent can only change their password and log out until they set a new one.
3. **List agents:** paginated; search by name, email or phone; filter by status (`ACTIVE`, `SUSPENDED`); sort by name, created date or won value. Columns: name, email, phone, license, commission rates, status, active deals, won this month, last login.
4. **Agent detail:** profile and stats (active clients, active deals, deals won and their value this month and this year, pending commissions). Stats come from database aggregates.
5. **Edit agent:** name, phone, license, sale and rental commission rates. Email change only if the new email is unique. A commission rate change applies to **future** commissions only.
6. **Reset password:** admin sets or generates a new temporary password, shown once; `mustChangePassword = true`; all of the agent's refresh tokens are revoked.
7. **Suspend:** status → `SUSPENDED`, all sessions revoked immediately, data kept. The confirmation shows how many open clients, owners, properties and deals the agent has. Their work is moved with Reassignment (reassignment.md).
8. **Reactivate:** status → `ACTIVE`.
9. **Delete:** only if the agent never logged in **and** has no related records. Otherwise error `AGENT_HAS_HISTORY`, suggesting to suspend instead.

## 4. Admin dashboard

- **Filters:** period (This month by default, Last month, This quarter, This year, Custom range) and agent (All or one). Periods are calculated in the agency time zone **Asia/Singapore**.
- **KPIs**, each with the change vs the previous period of equal length:
  - **Revenue:** sum of `finalValue` of deals `WON` in the period, Sale and Rent shown separately.
  - **Pipeline value:** sum of `expectedValue` of open deals (not `WON`/`LOST`), plus their count.
  - **Win rate:** won ÷ (won + lost), for deals closed in the period.
  - **Active agents:** count.
  - **New clients** in the period.
- **Sections:**
  - Pipeline by stage: count and value per stage (`NEW`, `VIEWING`, `OFFER`, `NEGOTIATION`, `CONTRACT`).
  - Revenue trend: monthly won value for the last 12 months.
  - Top agents: top 5 by won value in the period (name, deals won, value, win rate).
  - Lead sources: clients and won deals per source.
  - Commissions: totals for `PENDING`, `APPROVED`, `PAID`, for commissions won in the period (by won date, as in the commissions report).
  - Recent activity: the last 10 audit log entries.
- All math is done in the database, by the same reporting layer as the reports (reports.md §1), so the dashboard and the reports always agree. Results are cached in Redis for 60 seconds, keyed by the filters. Money is returned as strings with the currency.

## 5. Definitions

- **Agency currency:** all money figures are in `SGD`. Deals or commissions in another currency are not added to SGD totals.
- **Open deal / active deal:** stage `NEW`, `VIEWING`, `OFFER`, `NEGOTIATION` or `CONTRACT`, not deleted.
- **Active client:** assigned to the agent, not deleted, status `LEAD` or `ACTIVE`.
- **Open records** (suspend dialog): clients with status `LEAD`/`ACTIVE`, owners and properties not deleted, open deals.
- **Won / closed in a period:** by `closedAt`, using period boundaries in Asia/Singapore time.
- **Won this month** (agents list and sort): won value in the current calendar month, Asia/Singapore time.
- **Previous equal period:** calendar periods compare with the previous calendar period (last month, last quarter, last year); a custom range compares with the same number of days immediately before it.
- **Related records** (delete rule): any client, owner, property, viewing, deal, commission, activity, task, message, document, offer or stage change linked to the agent's user or profile.
