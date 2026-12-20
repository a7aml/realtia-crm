# Business Rules: Audit Log

Source of truth for viewing the audit trail. Defined by the project owner (Ahmed). Code that disagrees with this file is wrong; change this file first, then the code.

Status: rules approved by the owner (2026-11-30). Open questions answered with the proposed defaults (2026-11-30).

---

## 1. What is recorded (today)

- Every admin and agent write writes an `AuditLog` row in the same transaction: actor, action (e.g. `deal.stage_changed`), entity type and id, before/after of changed fields, request id, IP address, time (admin.md §1).
- Jobs write rows with no actor ("System"), e.g. expired offers, contract lifecycle, reassignment.
- Passwords, tokens and secrets are never stored.

## 2. Added by this module

- **Security events** are also recorded: sign-in succeeded (`auth.signed_in`), sign-in failed (`auth.sign_in_failed`, with the email typed, never the password), account locked (`auth.locked`, once, on the attempt that locks it), signed out of other sessions (`account.sessions_revoked`), password changed (`account.password_changed`), refresh-token reuse detected (`auth.token_reuse`) (security rules §13).
- The record of a security event is the account. Only a successful sign-in names that user as the actor; a failed attempt, a lockout and token reuse have no actor ("System"), since the person may not be the account holder.
- No change to what existing actions record.
- **Assistant** (ai-assistant.md §6): actions the assistant takes for an agent are the module's usual rows, with source "via AI assistant". An admin opening an agent's assistant conversation writes `assistant_conversation.viewed`, with the admin as actor and the agent's id.

## 3. Who sees it

- **Admins only.** Page `/admin/audit-log`. Agents have no access (403).
- The log is **read only**: no endpoint edits or deletes a row.

## 4. The audit log page

- **Columns:** time (agency time zone), actor (name and role, or "System"), action (readable label, e.g. "Deal stage changed"), record (type and name, a link when the record still exists), IP address.
- **Row detail** (side sheet): before and after values side by side, changed fields highlighted, request id, full time stamp.
- **Filters:** period (as on reports: this month, last month, this quarter, this year, custom, plus **all time**), actor (any user, or System), entity type, action, source (by user, or via AI assistant: ai-assistant.md §6), and a specific record (opened from a record page).
- **Order:** newest first. Cursor pagination, 50 rows per page (the table only grows).
- **Empty, loading and error states** as in design_rules.md.

## 5. Record history

- Admins see a **History** link on the detail page of clients, owners, properties, deals and agents, and in the commission detail. It opens the audit log filtered to that record, for all time.
- A **deal's** history also lists its offers, contract and commission (they are shown on the deal page and have no page of their own).

## 6. Export

- "Export CSV" with the current filters, through the existing export pipeline (reports.md §4): queued, private file, 5-minute link, 7-day cleanup, 100,000 rows max, 5 exports per hour, own exports only. Admins only.
- Before/after values are exported as JSON text in one column.

## 7. Retention

- Rows are kept for **24 months**, then deleted by a daily job (Singapore PDPA: keep personal data only as long as needed). Rows about money (commissions, contracts, offers) are kept for **7 years**.

## Decisions

- A failed sign-in for an email with no account is recorded with no linked user; the typed email is shown, to admins only.
- Readable action labels live in one map in the web app; an unknown action shows its raw code.
- The audit log is not cached (it must always be current).
- The CSV export is a separate export type (`audit-log`), not a report: there is no `/reports/audit-log`. Its filters are the audit log's; report filters (agent, deal type) are refused for it, and its filters are refused for reports (`EXPORT_INVALID_FILTERS`).
- The retention job runs daily at 04:00 Singapore time.

## Answered questions

1. Retention: **24 months**; rows about commissions, contracts and offers **7 years**.
2. The audit log stays **admin only**; agents do not see record history.
3. Sign-in **successes are recorded** too, with the other security events (§2).
