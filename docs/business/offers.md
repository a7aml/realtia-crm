# Business Rules: Offers

Source of truth for offers on deals. Defined by the project owner (Ahmed). Code that disagrees with this file is wrong; change this file first, then the code.

Status: rules given by the owner (2026-11-27). Decisions approved by the owner (2026-11-27).

---

## 1. Access

- Same as deals.md §1. Offers are recorded by the deal's agent only. Clients and owners see them read only in their portals (client-portal.md, owner-portal.md).

## 2. Fields

- `amount` (> 0; the monthly rent for `RENT` deals).
- `currency` (must equal the deal currency).
- `madeBy` (`CLIENT` / `OWNER`).
- `conditions` (optional).
- `expiresAt` (optional, must be in the future).

## 3. Rules when creating

- The deal must be open and in a stage that allows offers: `VIEWING`, `OFFER` or `NEGOTIATION`. A deal at `NEW` moves to `OFFER` automatically.
- Only **one `PENDING`** offer per deal, or the request is refused with `OFFER_PENDING_EXISTS`.
- After an offer is `ACCEPTED`, no new offers are allowed unless the deal is moved back a step. The back-step sets the accepted offer to `WITHDRAWN`, with a note.

## 4. Actions

- **Counter:** the current `PENDING` offer becomes `COUNTERED`, and a new `PENDING` offer is created with `parentOfferId`, made by the other party. The deal moves to `NEGOTIATION`.
- **Accept:** `PENDING` → `ACCEPTED` (`respondedAt` set). Only one `ACCEPTED` offer per deal. The property becomes `UNDER_OFFER`.
- **Reject:** `PENDING` → `REJECTED`.
- **Withdraw:** `PENDING` → `WITHDRAWN`.
- **Expire:** a queue job (BullMQ) marks `PENDING` offers past `expiresAt` as `EXPIRED`. It is idempotent and runs on a repeatable schedule.
- The first offer on a deal moves it to `OFFER` (deals.md §3).

## 5. Screens

- The deal detail page shows the offer chain as a timeline: amount, party, status, time and conditions.

## Decisions

- The expiry job runs **every 15 minutes**.
- An offer whose `expiresAt` has passed cannot be answered (`OFFER_EXPIRED`), even before the job marks it.
- Counter-offers may also carry conditions and an expiry.
- Accepting does not move the deal; the agent creates the contract (or moves to `CONTRACT`) next.
- Expired offers are recorded in the `AuditLog` with no actor (the system).
