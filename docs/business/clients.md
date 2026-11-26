# Business Rules: Clients

Source of truth for clients (buyers and renters). Defined by the project owner (Ahmed). Code that disagrees with this file is wrong; change this file first, then the code.

Status: rules given by the owner (2026-11-26). Decisions approved by the owner (2026-11-26).

---

## 1. Access

- Same as owners.md §1: agents create and edit their own clients, admins read all, another agent's client answers `404`, every write is audited, and the rules live in `clients.policy.ts`.

## 2. Fields

- `firstName`, `lastName`, `email` (optional), `phone` (optional), `intent` (`BUY`, `RENT`, `BOTH`), `leadSourceId` (optional), `notes` (optional).
- **At least one of email or phone** is required.
- When an agent creates a client, `assignedAgentId` is the current agent and the status is `LEAD`.

## 3. Duplicates are blocked

- The same email (case-insensitive) or the same phone (normalized) among **non-deleted** clients is refused with `CLIENT_DUPLICATE`.
- The same privacy rule as owners applies: never reveal the other record or its agent.

## 4. Status (state machine)

```
LEAD → ACTIVE → CLOSED
any → LOST   (lostReason required)
LOST → LEAD  (reopen)
```

- Invalid transitions are refused.
- `LEAD` becomes `ACTIVE` **automatically** when the client's first viewing is created (in the same transaction).

## 5. Preferences (one per client)

- `listingType`, `minBudget`/`maxBudget` (min ≤ max), `currency`, `propertyTypes[]`, `areas[]`, `minBedrooms`/`maxBedrooms`, `minBathrooms`, `minSizeSqm`/`maxSizeSqm`, `mustHaves[]`, `moveInDate`.

## 6. Delete

- Soft delete, only if the client has **no viewings**. Otherwise `CLIENT_HAS_HISTORY`.

## 7. Screens

- **Agent:**
  - list: search, filters for status, intent and source, pagination;
  - detail: contact, preferences, viewings, status actions;
  - create and edit, plus a preferences editor.
- **Admin:** list of all clients (filters for agent, source and status) and detail. Read only.

## Decisions

- `CLOSED → LOST` is **not** allowed. "Any → LOST" means `LEAD` or `ACTIVE`.
- A manual `LEAD → ACTIVE` is allowed, as well as the automatic one from the first viewing.
- Preferences: min ≤ max applies to budget, bedrooms and size. Any currency is accepted; the default is `SGD`.
- A phone number without a country code is treated as Singapore (+65), as for owners.
- **Delete** is also refused when the client has deals: viewings and deals are both history (`CLIENT_HAS_HISTORY`).
- **Inactive lead sources** are hidden from pickers but still shown on clients who already have them.
- **Portal-linked clients** (with a login): agents edit the CRM email and phone; the login email does not change.
- **Reopening** (`LOST → LEAD`) clears `lostReason`; the old reason stays in the audit log.
