# Business Rules: Activities

Source of truth for activities: the log of calls, emails, meetings, notes and messages with clients and owners. Defined by the project owner (Ahmed). Code that disagrees with this file is wrong; change this file first, then the code.

Status: rules approved by the owner (2026-12-02). Open questions answered with the proposed defaults (2026-12-02).

---

## 1. Core rules

- An activity records **something that already happened**: a contact or a note. It is not a to-do (that is a task, tasks.md).
- **Types:** Call, Email, Meeting, Note, Message, WhatsApp, SMS.
- Fields: **type**, optional **subject** (up to 200 characters), **body** (up to 5,000; required for a Note, optional otherwise), **when it happened** (date and time; default now; never in the future), **who logged it**.
- An activity is **linked to one record**: a client, an owner, a property or a deal. There are no General activities (a personal reminder is a task).
- Logging an activity only records it. Nothing is sent: Realtia does not place calls or send emails, WhatsApp or SMS (there is no messaging service yet).
- Activities are **history**: whoever logged one can edit or delete it for **24 hours**; after that it is fixed, and only an admin can delete it (with a reason).

## 2. Who can do what

| Action | Agent | Admin |
|---|---|---|
| Log | On records they own (their clients, owners, properties, deals) | — |
| See | All activities on records they own, whoever logged them | All, read only |
| Edit | Their own, for 24 hours | — |
| Delete | Their own, for 24 hours, for good | Any, with a reason |

- On a record the agent can read but does not own (another agent's shared listing, a deal on their listing), they see no activities.

## 3. Screens

- **Record pages** (client, owner, property, deal): an **Activity** section, newest first, with a "Log activity" form (type, when, subject, body) and a type filter. On the owner page it replaces the "Activity is coming soon" placeholder.
- A **deal** page also lists, marked as the client's, the activities logged on its **client** since the deal was created.
- **Agent dashboard:** "Recent activity" (agent-dashboard.md §3) stays as it is: the agent's own logged activities.
- There is no separate activities page for now.

## 4. Other modules

- **Reassignment:** activities stay as they are (reassignment.md: history stays with the old agent). They belong to the record: its current agent sees all of them, and the previous agent keeps only their own dashboard feed.
- **Deleting a record:** its activities stay in the database as history; they are no longer shown anywhere.
- **Audit:** logging, editing and deleting write `AuditLog` rows (`activity.created`, `activity.updated`, `activity.deleted`; an admin delete keeps its reason). The body is never copied into the audit log.

---

## Answered questions

1. **No General activities**: every activity is linked to a record.
2. Whoever logged it **edits it for 24 hours**; then it is fixed.
3. Whoever logged it **deletes it for 24 hours**, for good (audited); after that **only an admin deletes, with a reason**.
4. **Admins do not log** activities.
5. Activities **belong to the record**: its current agent sees all of them; the previous agent keeps only their dashboard feed.
6. The **deal page** shows the deal's activities and, marked, its client's since the deal was created.
7. **No `/activities` page** for now.
8. **Body required for Note** only; subject always optional.
