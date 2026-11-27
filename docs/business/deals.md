# Business Rules: Deals

Source of truth for deals (the sales pipeline). Defined by the project owner (Ahmed). Code that disagrees with this file is wrong; change this file first, then the code.

Status: rules given by the owner (2026-11-27). Decisions approved by the owner (2026-11-27).

---

## 1. Access (same for deals, offers and contracts)

- **Deal agent:** full access to deals where `deal.agentId` is the current agent (the client's agent).
- **Listing agent** of a shared property: **read only** on deals for their property. The client's contact details (email, phone) are never shown, and every write is refused with `403`.
- **Admin:** read only on everything. Writes get `403`.
- Anyone else gets `404`.
- Every write creates an `AuditLog` row.
- The rules live in each module's policy file (`deals.policy.ts`, `offers.policy.ts`, `contracts.policy.ts`).

## 2. Create

- Inputs: `clientId`, `propertyId`, `dealType` (`SALE`/`RENT`), `expectedValue` (default: the property price), `currency` (default: the property currency).
- The client must belong to the agent.
- The property must be the agent's own listing or a shared listing, with status `AVAILABLE`, `RESERVED` or `UNDER_OFFER`.
- `dealType` must match the property's `listingType`, or the request is refused with `DEAL_TYPE_MISMATCH`.
- Only **one open deal** (not `WON`/`LOST`) per client + property, or the request is refused with `DEAL_ALREADY_EXISTS`.
- A new deal starts at `NEW`. If a viewing already exists for this client + property, it starts at `VIEWING`.

## 3. Stages (state machine, in one place)

```
NEW → VIEWING → OFFER → NEGOTIATION → CONTRACT → WON
any open stage → LOST
LOST → (the stage it was lost at)   (reopen)
```

### Automatic moves

These happen through domain events, in the same transaction as the action that triggers them.

| Trigger | Move |
|---|---|
| A viewing is created for the deal's client + property | → `VIEWING` (only from `NEW`) |
| The first offer is made on the deal | → `OFFER` |
| A counter-offer is made | → `NEGOTIATION` |
| A contract is created | → `CONTRACT` |
| The contract is `SIGNED` | → `WON` |

### Manual moves

- **Forward:** only when the requirement is met.

  | Move to | Requirement |
  |---|---|
  | `OFFER` | at least 1 offer |
  | `NEGOTIATION` | a countered or pending offer |
  | `CONTRACT` | an `ACCEPTED` offer |
  | `WON` | never by hand; only through a signed contract |

- **Back:** exactly one step, with a required note.
- **LOST:** from any open stage. `lostReason` is required, one of `PRICE`, `CHOSE_OTHER_PROPERTY`, `FINANCING`, `UNRESPONSIVE`, `OWNER_WITHDREW`, `PROPERTY_UNAVAILABLE`, `OTHER`. A note is required when the reason is `OTHER`. The stage the deal was lost at is saved.
- **Reopen:** `LOST` goes back to the stage it was lost at, only if the property is still `AVAILABLE`, `RESERVED` or `UNDER_OFFER`.

### Every stage change

- Writes a `DealStageHistory` row (from, to, by, note) in the same transaction, and updates `stageChangedAt`.
- Uses optimistic concurrency on `Deal.version`. A stale version is refused with `DEAL_CONFLICT` (`409`).

## 4. Side effects (same transaction)

- **Offer accepted:** the property becomes `UNDER_OFFER`.
- **Deal won:**
  - the property becomes `SOLD` (sale) or `RENTED` (rent);
  - the client becomes `CLOSED`;
  - `finalValue` is the accepted offer or contract price, and `closedAt` is set;
  - **all other open deals** on that property become `LOST` (reason `PROPERTY_UNAVAILABLE`, note "Property no longer available");
  - a commission is created (commissions.md).
- **Deal lost, or a back-step that withdraws the accepted offer:** if no other deal on the property has an `ACCEPTED` offer, the property goes back to `AVAILABLE`.

## 5. Screens

- **Agent:**
  - a kanban board with columns `NEW` to `CONTRACT`, plus `WON`/`LOST` collapsed;
  - drag and drop, and a keyboard "Move to…" menu;
  - the count and total value of each column;
  - a list view with filters for stage, type, property, client, value and date;
  - a deal detail page: summary, client, property, viewings, offers timeline, contract, stage history, and the lost and reopen actions.
- **Admin:** the same board and list for all agents (filter by agent), read only.
- The agent dashboard's pipeline preview shows real data.

## Decisions

- **Going back with an accepted offer:** any back-step withdraws the accepted offer (with the back-step note). The property then goes back to `AVAILABLE` if no other deal on it has an `ACCEPTED` offer.
- **Going back from `CONTRACT`** is only allowed while the contract is `DRAFT`. The draft is deleted. After `SENT`, the only way out is `LOST`.
- **Client on win:** the client becomes `CLOSED` only when they have no other open deals.
- **Who can get a deal:** only `LEAD` or `ACTIVE` clients. `LOST` and `CLOSED` clients are refused.
- **Viewings that count:** only non-cancelled viewings count for starting at `VIEWING` and for the automatic move. A new viewing is linked to the open deal for the same client + property.
- **Listing agent:** sees deals on their listings through an "On my listings" filter in the list view, and a read-only detail page. These deals are not on their own board.
- **Editing a deal:** only `expectedValue`, while the deal is open.
- **Property statuses set by deals** (`UNDER_OFFER`, back to `AVAILABLE`, `SOLD`, `RENTED`) are system moves; agents still cannot set them by hand.
- **Reopening a deal that still holds an accepted offer** puts the listing back to `UNDER_OFFER` (the same side effect as accepting the offer).
- **Board totals** add up values in the agency currency (SGD) only, as on the dashboards.
- **Old free-text lost reasons** become `OTHER`, with the old text kept as the note.
- **Drag and drop:** native browser drag and drop plus the keyboard "Move to…" menu; no library.
- **Client on win**: a `LEAD` who never had a viewing is closed too (a system move, like the others).

