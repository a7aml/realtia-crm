# Business Rules: Client Portal (Buyers and Renters)

Source of truth for what a client sees and does after signing in. Defined by the project owner (Ahmed). Code that disagrees with this file is wrong; change this file first, then the code.

Status: rules approved by the owner (2026-12-03). Open questions answered with the proposed defaults (2026-12-03).

Already built: sign-up and sign-in (ADR 0005), messages with their agent (messages.md), linking a portal login to a client record (messages.md §2).

---

## 1. Core rules

- The portal is for users with the `CLIENT` role. Everything they see is **their own**: their client record, viewings, deals, documents, messages. They never see other clients, owners' contact details, commissions, agents' notes or the audit log.
- A client account is **linked** to one client record (`clients.userId`). Signing up creates a `LEAD` client record linked to the account, with lead source "Website" and no agent; it appears in the admin's Unassigned work to be assigned.
- The portal reads the same data the agents work on; nothing is copied. A change made by the agent shows in the portal at once, and the other way round.
- The client's **agent** is the agent assigned to their client record. The portal shows the agent's name, photo, email and phone.

## 2. Pages

| Page | What it does |
|---|---|
| **Listings** (`/listings`, `/listings/:id`) | Browse `AVAILABLE` listings: photos, price, facts, area; filter by sale or rent, type, price, bedrooms, district; sort by newest or price. Save a listing. Request a viewing. Public: no sign-in needed to browse; the owner's details and the exact unit number are never shown; saving and requesting a viewing ask the visitor to sign in or sign up. |
| **Home** (`/portal`) | Next viewings, open deals with their stage, unread messages, saved listings, and new listings matching their preferences. |
| **Preferences** (`/portal/preferences`) | The client edits their own search preferences (the same fields agents edit, clients.md). The agent sees changes at once. |
| **Saved** (`/portal/saved`) | Saved listings; a listing that is no longer available stays, marked "No longer available". |
| **Viewings** (`/portal/viewings`) | Upcoming and past viewings: property, time, status, agent. Request a viewing (a day and a time); cancel an upcoming one with a reason. No rescheduling by the client: cancel and request again, or ask the agent. |
| **My deals** (`/portal/deals`, `/portal/deals/:id`) | Their deals: property, stage, offers (amounts, status, who made them) and the contract's status. Read only: the client asks their agent to make or answer an offer (offers.md). |
| **Contracts** | On the deal page: status, dates, price; download the signed PDF (5-minute link, contracts.md §4). |
| **Documents** (`/portal/documents`) | Documents on their own client record and the signed contracts of their deals. Upload their own files: Identity, Financial or Other, same file rules (documents.md §1). |
| **Messages** (`/messages`) | Already built. |
| **Notifications** | A bell like the staff one, with the client's events (§4). |
| **Account** (`/account`) | Edit name and phone, change password, sign out other sessions (as account.md for staff). |

## 3. Who can do what

| Action | Client |
|---|---|
| Browse, save listings, edit preferences | Any client account |
| Request a viewing | Any client account. It creates a `REQUESTED` viewing for their agent, who confirms or reschedules it (viewings.md). A client with no agent yet gets the listing's agent as their agent at that moment (audited). |
| Cancel a viewing | Their own `REQUESTED` or `CONFIRMED` viewing, before it starts, with a reason |
| See deals, offers, contracts | Their own, read only |
| Download a signed contract | Their own deals |
| See documents | On their own client record (all types, they are theirs) and their deals' signed contracts; never documents on properties or owners |
| Upload a document | To their own client record; the agent is notified |

## 4. Notifications (portal bell)

| Event | Shown to the client |
|---|---|
| Their viewing was confirmed, rescheduled, cancelled or completed | Yes |
| An offer on their deal was made, countered, accepted, rejected or expired | Yes |
| Their contract was signed, activated or ended | Yes |
| A message unread for an hour (messages.md §4) | Yes (already stored today) |

And for the agent (staff bell): a client **requested** or **cancelled** a viewing, **uploaded** a document, or **changed** their preferences.

## 5. Records kept

- Every client write (viewing request or cancel, preferences, saved listings, document upload, account changes) writes an `AuditLog` row with the client as the actor. Saving and unsaving a listing are not audited; the agent sees the client's saved listings on the client page.

---

## Build decisions

- The client's own pages live under `/portal` (the agent app already uses `/viewings`, `/deals` and `/documents`). `/listings`, `/messages` and `/account` are shared addresses.
- A client signs in to `/portal`; sign-in and sign-up both return to the page that asked (e.g. a listing).

## Answered questions

1. **Signing up creates a `LEAD` client record** linked to the account (lead source "Website", no agent), shown in Unassigned work.
2. **`/listings` is public**: `AVAILABLE` listings, no owner details or exact unit number; saving and viewing requests need an account.
3. A viewing request is a **`REQUESTED` viewing for the client's agent**; with no agent yet, **the listing's agent becomes their agent** (audited).
4. **No rescheduling** by the client.
5. **Offers are read only** in the portal.
6. **Clients upload** Identity, Financial or Other files to their own record; the agent is notified.
7. **Agent notifications** as in §4.
8. **Saved listings are not audited**; the agent sees them on the client page.
9. **Two parts.** Part 1: public Listings, Saved, Preferences, Home, Viewings, Account, the sign-up record. Part 2: My deals, Contracts, Documents, Notifications bell.
