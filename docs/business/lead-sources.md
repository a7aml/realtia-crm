# Business Rules: Lead Sources

Source of truth for lead sources (where clients come from). Defined by the project owner (Ahmed). Code that disagrees with this file is wrong; change this file first, then the code.

Status: rules given by the owner (2026-11-28). Decisions approved by the owner (2026-11-28).

---

## 1. Admin

- **Create:** name required, trimmed, 1–100 characters, unique case-insensitive, or refused with `LEAD_SOURCE_DUPLICATE`.
- **Rename:** the same validation. Existing clients show the new name.
- **Deactivate / reactivate** (`isActive`). Inactive sources are hidden from agent forms but stay on existing clients.
- **Delete:** only if no client uses it, or refused with `LEAD_SOURCE_IN_USE` ("Deactivate instead").
- **Sort order:** a `sortOrder` field; drag and drop plus keyboard reorder; dropdowns use this order.
- **Admin list:** name, status, clients count, won deals, conversion rate (won deals ÷ clients), with the period filter.
- Every write creates an `AuditLog` row.

## 2. Agent

- Read only: the sources for dropdowns. Any write answers `403`.

## 3. Clients

- `leadSourceId` is **required** for new and edited clients ("Other" is always available).
- Safe migration: existing clients with no source get "Other", then the column becomes required (expand → migrate → contract, database_rules §6.3).
- Seed defaults: PropertyGuru, 99.co, Facebook, Instagram, Referral, Walk-in, Website, Other.

## Decisions

- **"Other" is a protected system source:** it cannot be deleted, deactivated or renamed (`LEAD_SOURCE_PROTECTED`). Existing sources stay as they are; migrations only add "Other".
- **Required in steps:** the API first required a source on create and edit and backfilled existing clients with "Other"; a later cleanup migration made `clients.leadSourceId` `NOT NULL` (the "contract" step). A source that clients use cannot be deleted, in the API or the database.
- **Conversion rate** = deals won in the period (by close date) ÷ new clients created in the period, both for that source. It can be above 100% in a short period.
- **Clients count** in the admin list = clients created in the period with that source; **won deals** = deals won in the period whose client has that source.
- The read endpoint returns every source with its `isActive` flag, in sort order: pickers offer the active ones, filters and existing clients still show inactive ones (clients.md decisions).
- A chosen source must be active, unless it is the one the client already has.
