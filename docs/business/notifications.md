# Business Rules: Notifications

Source of truth for in-app notifications. Defined by the project owner (Ahmed). Code that disagrees with this file is wrong; change this file first, then the code.

Status: rules approved by the owner (2026-11-30). Open questions answered with the proposed defaults (2026-11-30).

---

## 1. Core rules

- Notifications are **in-app only**: the bell in the top bar and a notifications page. No email or SMS in this module (there is no mail service yet; ADR 0006).
- A notification goes to **one user**. Nobody is notified about their own action.
- A notification is created in the **same transaction** as the change it reports, so a rolled-back change never notifies.
- It holds a title, a short body, the record it is about, and a link. It never contains secrets or document contents.
- Opening the link re-checks access: if the user can no longer see the record (e.g. it was reassigned), the page shows "no longer available" instead of the record.

## 2. Events (staff)

| Event | Who is notified | Replaces placeholder |
|---|---|---|
| A viewing is booked on your listing by another agent | The listing agent | viewings.md (audit row only) |
| A viewing on your listing is confirmed, cancelled, completed or marked no-show by another agent | The listing agent | — |
| An offer is made on your listing by another agent's client | The listing agent | — |
| An offer on your deal expired (job) | The deal agent | — |
| Records were reassigned to you / away from you | The new agent / the previous agent (one notification per reassignment, with counts) | reassignment.md (audit row only) |
| A rental contract ends in 60 days and in 30 days | The deal agent | contracts.md (audit row only) |
| A contract expired (job) | The deal agent | — |
| Your commission was approved, paid, adjusted or cancelled | The agent | — |
| A client was assigned to you by an admin | The agent (this happens only through reassignment, so it is the reassignment notification above) | — |
| Your CSV export is ready or failed | The user who asked (agents and admins) | — |

- Tasks, messages and the client/owner portals add their own events when those modules are built.

## 3. Delivery

- **Realtime:** the bell's unread count and new items arrive over Socket.io while the app is open (security rules §10: authenticated handshake, each user only joins their own room).
- If the socket is down, the app checks for new notifications every 60 seconds.
- How it works: ADR 0010 (rows written in the change's transaction; a Redis signal after commit; the socket carries no data, the tab refetches over HTTP).
- The bell shows the unread count (9+ above nine) and the latest 10; "View all" opens `/notifications` (agents) or `/admin/notifications` (admins).

## 4. Reading

- Opening a notification marks it read. "Mark all as read" marks every unread one.
- The page lists all notifications, newest first, filter: all / unread; cursor pagination.
- Users cannot delete notifications; old ones are removed automatically (§5).

## 5. Retention

- Read notifications older than **90 days** and any notification older than **180 days** are deleted by a daily job.

## Decisions

- Duplicate protection: the same event for the same record and user is created once (e.g. a retried job does not notify twice).
- Contract reminders are sent once per contract per threshold, even if the job runs again.
- A suspended user receives no new notifications.
- Links: viewings and offers open the listing or the deal; reassignments open the client (or owner) list for the new agent and the dashboard for the previous one; contracts open the deal; commissions the commissions page; exports the exports page.
- An offer notifies the listing agent when the client makes it, as a first offer or as a counter on another agent's deal.
- Retention runs daily at 04:30 Singapore time.

## Answered questions

1. **No preferences** in this module: every user gets every notification meant for them.
2. **Admins** get only their own export notifications; the other events in §2 go to agents.
3. **No email** for now.
