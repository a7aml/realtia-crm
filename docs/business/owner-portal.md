# Business Rules: Owner Portal (Landlords and Sellers)

Source of truth for what an owner sees and does after signing in. Defined by the project owner (Ahmed). Code that disagrees with this file is wrong; change this file first, then the code.

Status: rules approved by the owner (2026-12-04). Open questions answered with the proposed defaults (2026-12-04).

Already built: sign-up and sign-in with the `OWNER` role (ADR 0005), linking a portal login to an owner record by the agent (messages.md §2), messages with their agent (messages.md), the shared `/account` page (basic), the portal bell and notifications page (client-portal.md, part 2).

---

## 1. Core rules

- The portal is for users with the `OWNER` role. Everything they see is **their own**: their owner record, their properties, and the viewings, deals, offers, contracts and documents on those properties. They never see clients' names or contact details, commissions, agents' notes, viewing notes, other owners or the audit log.
- An owner account is **linked** to one owner record (`owners.userId`). Signing up does **not** create an owner record: the account waits until the agent links it on the owner page (messages.md §2). Until then the portal shows "Your account is not linked yet; your agent will link it", with the agency's contact and the Account page only.
- The portal reads the same data the agents work on; nothing is copied. A change made by the agent shows in the portal at once.
- The owner's **agent** is the agent assigned to their owner record (name, photo, email, phone). Each property also shows its listing agent, which is usually the same agent.
- The buyer or tenant on a deal is shown only as **"Buyer"** or **"Tenant"**.

## 2. Pages

All owner pages live under `/owner` (clients use `/portal`). `/messages` and `/account` are shared addresses.

| Page | What it does |
|---|---|
| **Home** (`/owner`) | Their properties with status, the next viewings on them, open offers waiting for an answer, contracts ending soon, unread messages. |
| **My properties** (`/owner/properties`, `/owner/properties/:id`) | Their non-deleted properties: photos, price, status, facts, the full address (it is theirs), the listing agent. The detail page shows the property's viewings, deals with their offers, and contracts. **Read only**: changes go through the agent. |
| **Viewings** (`/owner/viewings`) | Upcoming and past viewings on their properties: property, time, status. Never the client, notes or feedback text. |
| **Offers** | On the property detail page, per deal: amount, who made it (buyer/tenant or the owner), status, conditions, expiry, the counter chain. **Read only**. |
| **Contracts** | On the property detail page: type, status, dates, price, deposit; download the signed PDF (5-minute link, contracts.md §4, audited). |
| **Documents** (`/owner/documents`) | Documents on their own owner record and on their properties (all types, e.g. title deed, floor plan), plus the signed contracts of their properties' deals. Upload: to their own record or to one of their properties, types Identity, Title deed, Floor plan, Financial or Other, same file rules (documents.md §1). Never deal documents other than the signed contract. |
| **Messages** (`/messages`) | Already built. |
| **Notifications** (`/owner/notifications`) | The bell in the owner header, with the owner's events (§4). |
| **Account** (`/account`) | Edit name and phone, change password, sign out other sessions (as for clients). |

## 3. Who can do what

| Action | Owner |
|---|---|
| See properties, viewings, deals, offers, contracts | Their own properties only, read only |
| Download a signed contract | Contracts of their own properties |
| See documents | §2 Documents; another owner's or another property's file answers `404` |
| Upload a document | To their own record or their own property; the property's agent (or the owner's agent for record files) is notified |
| Delete or rename a document | Never (the agent does it) |

## 4. Notifications (owner bell)

| Event on one of their properties | Shown to the owner |
|---|---|
| A viewing was booked, confirmed, rescheduled, cancelled or completed | Yes ("A viewing of <property> is booked for <time>") |
| An offer was made, countered, accepted, rejected or expired | Yes |
| A contract was signed, activated or ended | Yes |
| A message unread for an hour (messages.md §4) | Yes (already stored today) |

And for staff: the agent hears when the owner **uploads** a document. Nobody is notified of their own action; an owner with no linked login is skipped.

## 5. Records kept

- Every owner write (document upload, account changes) writes an `AuditLog` row with the owner as the actor. Downloads of Identity, Financial and contract files are audited (documents.md).

---

## Build decisions

- `homePathFor('OWNER')` becomes `/owner`.
- The portal frame (header, nav, bell, mobile menu) is shared with the client portal; only the nav items differ.
- No migration expected: owners, properties, viewings, deals, offers, contracts and documents already hold everything.

## Answered questions

1. **Signing up creates no owner record**; the agent links the account on the owner page (messages.md §2).
2. The buyer or tenant is shown only as **"Buyer"/"Tenant"**, never a name or contact.
3. **Viewing feedback is not shown** (neither text nor rating).
4. **Properties are read only**; the owner asks the agent by message.
5. **Offers are read only**.
6. **Upload types:** Identity, Title deed, Floor plan, Financial, Other.
7. **Withdrawn, sold and rented properties** stay listed with their status; soft-deleted ones are hidden.
8. **One part.**
