# Business Rules: Personal Data Requests (PDPA)

Source of truth for how a person gets a copy of their personal data and has it erased. Defined by the project owner (Ahmed). Code that disagrees with this file is wrong; change this file first, then the code.

Status: rules approved by the owner (2026-12-09). Open questions answered with the proposed defaults (2026-12-09).

Already decided elsewhere: audit rows are kept 24 months, 7 years for money (audit-log.md §7); a client's Identity documents are deleted for good at once on an erasure request (documents.md, decision 3); messages are deleted with the conversation when data is erased (messages.md §5); security rules §12 ("support data deletion and export requests").

---

## 1. Core rules

- A **request** is about one **client** or one **owner** record (and its portal login, if any). Two kinds:
  - **Access:** a copy of the personal data the agency holds about them.
  - **Erasure:** their personal data is removed. It cannot be undone.
- Corrections need no new flow: agents already edit their records, and portal users edit their name and phone on Account.
- Staff accounts (agents, admins) are out of scope: they are employees, handled by the admin's agent screens (admin.md).
- **Admins** handle requests (they are the agency's data protection contact). Agents cannot erase anyone; an agent who receives a request by phone or email tells the admin.
- Requests are answered within **30 days** (PDPA). The admin list shows the due date and marks overdue ones.

## 2. Access requests

| From | How |
|---|---|
| A portal user (client or owner) | Account page, "Download my data": self-service, no admin step. The file is ready in a minute and can be downloaded for **7 days** (like exports, reports.md). |
| Someone without a portal login | The admin opens the client or owner page and chooses "Data request → Copy of data"; the admin downloads the file and sends it to the person. |

- The file is **JSON**, built by a queue job. It holds: the record's fields (name, email, phone, type, status; notes written about them are **not** included), preferences, saved listings, viewings (date, property, status), deals with offers and contract summary, messages they sent and received, notifications sent to them, and the **list** of their documents (name, type, date). The documents themselves are downloaded from the portal's Documents page, or sent by the admin.
- Never in the file: other people's personal data (the other side of a deal is "buyer"/"tenant"/"owner"), commissions, the audit log, internal agent notes.

## 3. Erasure requests

| From | How |
|---|---|
| A portal user | Account page, "Delete my account and data": they confirm by typing their email; the request waits for an admin. They can cancel it while it waits. |
| Someone without a portal login | The admin opens the record and chooses "Data request → Erase". |

- The admin opens the request and sees a **preview**: what will be erased and what will be kept (and why). The admin approves (typing the person's name) or refuses with a reason.
- **Refused while something still needs the data:** an open deal, a `SIGNED` or `ACTIVE` contract, or (owners) a property that is `AVAILABLE`, `RESERVED` or `UNDER_OFFER`. The preview names what blocks it; the admin closes those first or refuses with the reason.

### What erasure does (one transaction, then file deletion)

| Data | What happens |
|---|---|
| Client or owner record | Kept as a shell so deals and history still add up: name becomes "Erased client" / "Erased owner", email, phone, notes and preferences are cleared, and it is soft deleted (it leaves every list). Duplicate checks ignore it. |
| Portal login | Signed out everywhere; name, phone and avatar cleared; email replaced by a placeholder so the address can sign up again; the account can never sign in. Saved listings deleted. |
| Documents on their record | All deleted **for good at once** (file and row), not after 30 days. |
| Messages | The conversation and all its messages deleted for good. |
| AI assistant conversations | Every agent conversation that referred to the record, or to the client's deals or the owner's listings, deleted for good (ai-assistant.md §7). |
| Activities and tasks about them | Text cleared ("Erased"), type and date kept; open tasks cancelled. |
| Viewings | Kept (property, time, status, agent); notes, feedback text and cancel reason cleared; rating kept. |
| Deals, offers, contracts, commissions | **Kept** (money records, 7 years): they point at the erased shell, so no name shows. Signed contract PDFs are kept for the same reason. |
| Notifications that name them | Deleted (staff and portal ones whose link points at the record or its conversation). |
| Audit log | Kept until its normal retention (24 months, 7 years for money): it is append-only and admin-only. |
| CSV exports | Not touched; they expire after 7 days (reports.md). |

## 4. Who can do what

| Action | Portal user | Agent | Admin |
|---|---|---|---|
| Download a copy of their own data | Yes (self-service) | — | — |
| Ask for erasure of their own data | Yes (waits for an admin) | — | — |
| Record a request for someone without a login | — | — | Yes |
| See and handle requests | — | — | Yes (list, preview, approve, refuse) |

## 5. Notifications

- The admins hear of a new erasure request, and of a request 7 days from its due date that is still open.
- The person hears (bell, while they can still sign in) that their copy is ready, or that their erasure was refused and why. After an approved erasure there is nobody left to tell.
- The record's agent hears that the record was erased (no name in the notification: "A client record you handled was erased").

## 6. Records kept

- A **privacy request** row: kind, status (`PENDING`, `COMPLETED`, `REFUSED`, `CANCELLED`), record type and id, who asked and who handled it, dates, refusal reason. No copy of the personal data. Kept **24 months** as proof that the request was answered.
- Every step writes an `AuditLog` row (`privacy.requested`, `privacy.export_ready`, `privacy.erased`, `privacy.refused`, `privacy.cancelled`) with ids only.

## 7. Screens

- **Portal Account page** (clients and owners): a "Your data" section with "Download my data" (and the file list) and "Delete my account and data".
- **Admin:** `/admin/privacy-requests`: list (kind, person, status, received, due), filters by status and kind; the request page with the preview and the approve or refuse actions. "Data request" on the admin's client and owner pages.

---

## Answered questions

1. Erasure keeps a **shell record** ("Erased client" / "Erased owner") so deals, contracts and commissions still add up.
2. **Audit rows are kept** until their normal retention; their snapshots are not blanked.
3. Agents' notes are **not in the access copy** and are **cleared on erasure**.
4. The portal access copy is **self-service**, with no admin step.
5. Erasure is **blocked** by an open deal, a `SIGNED` or `ACTIVE` contract, or an owner's `AVAILABLE`, `RESERVED` or `UNDER_OFFER` listing.
6. Documents are **listed, not attached** in the access copy (no new library).
7. Erased records show only as "Erased client" / "Erased owner" in deal history.
8. **One part.**
