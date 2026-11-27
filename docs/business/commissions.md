# Business Rules: Commissions

Source of truth for commissions. Defined by the project owner (Ahmed). Code that disagrees with this file is wrong; change this file first, then the code.

Status: short note (2026-11-27). The full Commissions module comes later.

---

## 1. Automatic commission on a won deal

- When a deal becomes `WON`, a `Commission` is created in the same transaction:
  - `agentId` is the deal's agent;
  - `amount` = `finalValue` × the agent's current `commissionRate` / 100;
  - the rate used is saved on the commission;
  - status `PENDING`.
- If the agent has no rate, the agency default from config is used (`AGENCY_DEFAULT_COMMISSION_RATE`, default `2`).
- There is no UI yet, except showing the commission on the deal detail page.

## Decisions

- The formula is the same for `RENT` deals, where `finalValue` is the monthly rent.
