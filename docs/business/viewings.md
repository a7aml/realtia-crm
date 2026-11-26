# Business Rules: Viewings

Source of truth for viewings. Defined by the project owner (Ahmed). Code that disagrees with this file is wrong; change this file first, then the code.

Status: rules given by the owner (2026-11-26). Decisions approved by the owner (2026-11-26).

---

## 1. Access

- Same as owners.md §1: agents create and edit their own viewings, admins read all, another agent's viewing answers `404`, every write is audited, and the rules live in `viewings.policy.ts`.

## 2. Fields

- `clientId`, `propertyId`, `scheduledAt`, `durationMinutes` (default 30, allowed 15–180), `notes`.
- `agentId` is the current agent.

## 3. Rules when creating

- The client must belong to the agent.
- The property must be `AVAILABLE`, `RESERVED` or `UNDER_OFFER` (own or shared listing, see properties.md §1).
- `scheduledAt` must be in the future.
- **No overlap:** an overlapping, non-cancelled viewing for the **same agent** or the **same property** is refused with `VIEWING_TIME_CONFLICT`. The check runs inside a transaction to avoid race conditions.
- Creating a viewing for a `LEAD` client sets the client to `ACTIVE` in the same transaction.

## 4. Status (state machine)

```
REQUESTED → CONFIRMED → COMPLETED
REQUESTED / CONFIRMED → CANCELLED (reason required)
REQUESTED / CONFIRMED → NO_SHOW   (only after the scheduled time)
```

- **Reschedule:** change the time of a `REQUESTED` or `CONFIRMED` viewing, with the same conflict checks.
- **Feedback** (text) and **rating** (1–5) only when `COMPLETED`.

## 5. Shared listings

- If the property is another agent's listing, the listing agent will get a notification later (Notifications module). For now, only the `AuditLog` row is written.

## 6. Time

- Times are stored in UTC and shown in Asia/Singapore time.

## 7. Screens

- **Agent:**
  - calendar (day, week, month) and list view;
  - create and reschedule in a Sheet;
  - status actions and a feedback form.

  Viewings are also shown on the client and property detail pages.
- **Admin:** calendar and list of all agents' viewings (filters for agent, property, status and date). Read only.

## Decisions

- `COMPLETED` is only allowed after the scheduled start time.
- Only `REQUESTED` and `CONFIRMED` viewings block a time slot.
- No buffer between viewings: only real overlaps conflict.
- A migration adds the `notes` column to `viewings`.
- Rescheduling also needs the listing to still be open for viewings (`AVAILABLE`, `RESERVED` or `UNDER_OFFER`), like booking.
- On their own listing, the listing agent sees other agents' viewings as busy slots: time, status and the booking agent, never the client, notes or feedback.
