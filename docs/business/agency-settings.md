# Business Rules: Agency Settings

Source of truth for agency-wide settings. Defined by the project owner (Ahmed). Code that disagrees with this file is wrong; change this file first, then the code.

Status: rules approved by the owner (2026-11-30). Open questions answered with the proposed defaults (2026-11-30).

---

## 1. Scope

- One agency per installation. Settings are one record, edited by **admins only** at `/admin/settings` (the disabled "Settings" item in the admin menu).
- Agents read the settings they need (e.g. the agency name) but never change them.

## 2. Settings

| Setting | Rules | Today |
|---|---|---|
| Agency name | Required, 2–100 characters. Shown in the top bar and on exports. | Hard-coded sample name in the top bar |
| Branch name | Optional, up to 100 characters. Shown after the agency name. | Hard-coded |
| Default sale commission rate | 0–100 %, 2 decimals. Used when an agent has no sale rate (commissions.md §1). | `DEFAULT_SALE_COMMISSION_RATE` env |
| Default rental commission rate | 0–100 %, 2 decimals (100 = one month's rent). | `DEFAULT_RENTAL_COMMISSION_RATE` env |
| Stuck deal threshold | 1–90 days. Pipeline report (reports.md §3). | `STUCK_DEAL_DAYS` env |
| Currency | **Read only**, shown for information. | `AGENCY_CURRENCY` env |
| Time zone | **Read only**, shown for information. | `AGENCY_TIME_ZONE` env |

- Currency and time zone stay in configuration: changing them would silently change the meaning of every stored amount and every period.
- On first use the record is created from the current environment values (`DEFAULT_SALE_COMMISSION_RATE`, `DEFAULT_RENTAL_COMMISSION_RATE`, `STUCK_DEAL_DAYS`), so nothing changes until an admin edits it. After that, those variables are no longer read. If the record is created this way the agency name is "Realtia"; the demo seed sets "Realtia Demo Realty" / "Orchard Branch".

## 3. When a change applies

- **Commission defaults:** only commissions created **after** the change. Existing commissions keep their saved rate and basis (commissions.md §2).
- **Stuck threshold:** immediately, for every report and dashboard view.
- **Names:** immediately everywhere.

## 4. Saving

- The form saves all fields at once. Two admins editing at the same time: the second save is refused (`SETTINGS_STALE`, reload to see the other change) — no silent overwrite.
- Every save writes an `AuditLog` row `settings.updated` with before/after of the changed fields.
- Settings are cached in Redis (shared by every API instance and the worker); a save clears the cache at once. Report results are cached per stuck threshold, so a new threshold shows at once too.
- A save that changes nothing writes no audit row and keeps the version.
- The audit row has record type `AgencySettings` and no record id (there is only one).

## Decisions

- No logo upload in this module (it comes with Documents or the public site).
- Every staff member reads the name and branch (`GET /agency`, for the top bar); only admins read and save the rest (`/admin/settings`).
- The top bar shows "Agency / Branch" as text: with one agency there is nothing to switch to.
- Offer and contract timings (offer expiry job every 15 minutes, contract job at 06:00, renewal reminders at 60 and 30 days) stay fixed in code, as approved in offers.md and contracts.md.

## Answered questions

1. **Branch name: yes** (optional), as in §2.
2. **Contact details and registration number: later**, with the screen that uses them. They are not built in this module.
3. Renewal reminder days **stay fixed** at 60 and 30 (contracts.md).
