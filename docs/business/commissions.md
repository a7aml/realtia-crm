# Business Rules: Commissions

Source of truth for commissions and commission rates. Defined by the project owner (Ahmed). Code that disagrees with this file is wrong; change this file first, then the code.

Status: rules given by the owner (2026-11-27). Decisions approved by the owner (2026-11-27).

---

## 1. Commission rates

- Every agent has two rates:
  - `saleCommissionRate`: % of the final sale price (e.g. `2.00`);
  - `rentalCommissionRate`: % of the **monthly** rent (e.g. `100.00` = one month's rent).
- Agency defaults come from validated config until the Agency Settings module exists: `DEFAULT_SALE_COMMISSION_RATE`, `DEFAULT_RENTAL_COMMISSION_RATE`. They are used when an agent has no rate.
- Agents Management (create, edit, detail, list) shows both rates. A rate change applies to **future** commissions only.

## 2. Automatic commission on a won deal

- When a deal becomes `WON`, a `Commission` is created in the same transaction:
  - `agentId` is the deal's agent;
  - `amount` = `finalValue` × (sale deal ? sale rate : rental rate) / 100;
  - the rate used and the **basis** (`SALE` / `RENTAL`) are saved on the commission;
  - status `PENDING`.
- No agency split for now: the agent gets the full commission.

## 3. Status

```
PENDING → APPROVED → PAID
PENDING / APPROVED → CANCELLED
```

- `PAID` is final: no edits, no cancel.
- An invalid move is refused with `COMMISSION_INVALID_STATUS_TRANSITION`.

## 4. Admin actions (writes allowed: it is agency money; every action → AuditLog)

- **Approve:** one or many (bulk). Only `PENDING`.
- **Mark as paid:** `paidAt` (a date, not in the future) and `paymentReference` (required, max 100 characters). Only `APPROVED`. Bulk allowed with one date and reference.
- **Adjust amount:** only `PENDING` or `APPROVED`; the new amount is ≥ 0; a reason is required. Every adjustment is saved (old amount, new amount, reason, by, at).
- **Cancel:** a reason is required: `DEAL_FELL_THROUGH`, `ERROR`, or `OTHER` with a note.

## 5. Screens

- **Admin `/admin/commissions`:**
  - totals for the selected period: pending, approved, paid (amount and count);
  - table: agent, deal, property, type (sale/rent), final value, rate, amount, status, won date, paid date, reference;
  - filters: agent, status, period (by won date, Asia/Singapore), type; sort and pagination;
  - bulk select → Approve / Mark as paid;
  - detail sheet: deal link, rate and basis, status history, adjustments.
- **Agent `/commissions`:** own commissions only, read only: totals (pending, approved, paid) and the table with the same filters. No actions.
- **Agent dashboard:** the pending commission uses real data.
- Another agent's commission answers `404`; any agent write answers `403`.

## Decisions

- **Default rates:** sale `2.00`, rental `100.00` (one month's rent).
- **Old rate column:** `commissionRate` is copied into `saleCommissionRate` and no longer read. It is dropped in a later, separate migration (expand → migrate → contract, database_rules §6.3).
- **Existing commissions** keep their amounts; their basis is filled in from the deal type and their won date from the deal.
- **Adjustments** are stored in a `commission_adjustments` table (the detail sheet and later reports read them directly), and each is also in the `AuditLog`. The **status history** shown in the detail sheet is read from the `AuditLog`.
- A **0% rate** creates a commission of `0` (amounts may be 0).
- **Bulk actions are all-or-nothing:** if any selected commission is in the wrong status, nothing changes and the error lists those commissions.
- **Pending commission on the agent dashboard:** a line in the "Sales this year" card: unpaid commission (`PENDING` + `APPROVED`) and its count.
- Money totals count the agency currency (SGD) only, as on the dashboards.
- The amount is rounded to the cent (half up), computed in decimal (never floats).
