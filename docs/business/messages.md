# Business Rules: Messages

Source of truth for in-app messages between agents and their clients and owners. Defined by the project owner (Ahmed). Code that disagrees with this file is wrong; change this file first, then the code.

Status: rules approved by the owner (2026-12-02). Open questions answered with the proposed defaults (2026-12-02).

---

## 1. Core rules

- A **conversation** is between **one agent and one client** (`AGENT_CLIENT`) or **one agent and one owner** (`AGENT_OWNER`). There are no group chats and no agent-to-agent or admin chats.
- The other side must have a **portal login** linked to their client or owner record (§2, linking). A client or owner without one cannot be messaged; the agent sees why.
- **One conversation per pair** (agent, client or owner). It may name a **property** it started about; later messages need not be about it.
- A **message** is text only: 1 to 2,000 characters. No attachments in this module (documents.md covers files).
- Messages are **in-app only**: nothing is sent by email, SMS or WhatsApp (there is no such service yet).
- A message cannot be edited. Its sender can **delete** it within 15 minutes; it then shows "Message deleted".

## 2. Who can do what

| Action | Agent | Client / owner (portal) | Admin |
|---|---|---|---|
| Start a conversation | With their own linked clients and owners | With their assigned agent only | — |
| Read and send | In their conversations | In their conversations | — |
| Link a portal login to a client or owner | On their own records | — | Also unlink |

- **Linking:** on a client or owner page, when a portal account with the **same email** exists (role `CLIENT` for a client, `OWNER` for an owner) and is not linked to another record, the record's agent can link it. Linking and unlinking write `AuditLog` rows. Only an admin can unlink. Self-service linking belongs to the portal modules.
- **Admins cannot read conversations**: they are private between the agent and the client or owner.
- When a client or owner is **reassigned**, their conversation moves to the new agent: the new agent sees the whole history and replies from then on; the previous agent loses access.
- A **suspended or deleted** user cannot read or send; the other side sees the conversation as closed.
- Deleting a client or owner (soft delete) closes their conversation; it stays in the database as history.

## 3. Screens

- **Agent:** `/messages`: the conversation list (newest first, unread marked, search by name) and the open conversation side by side (one at a time on mobile). A "Message" button on client and owner pages opens or starts their conversation.
- **Client / owner portal:** `/messages`: the same list and thread, with their agent. The rest of the portal pages stays out of scope.
- **Unread:** each conversation shows its unread count; the sidebar's "Messages" item shows the total.

## 4. Delivery

- **Live:** new messages and read receipts arrive over the existing Socket.io connection (ADR 0010): the server signals "conversation changed" and the tab refetches over HTTP; no message text travels over the socket.
- Sending is a normal HTTP request, so it is rate limited, validated and audited like every write (security rules §10).
- **Read state:** opening a conversation marks it read up to the latest message. The other side sees "Seen" under their last message.
- **Notifications:** no bell notification per message; the unread badge is enough. If a message is still unread **1 hour** after it was sent, the recipient gets one bell notification (`MESSAGE_RECEIVED`) for that conversation, at most one per conversation per day.

## 5. Records kept

- Messages are kept for as long as the client or owner exists; they are deleted with the conversation when their data is erased (PDPA flow, later). Starting a conversation and deleting a message write `AuditLog` rows (`conversation.started`, `message.deleted`); sending does not (it would copy every message into the audit log). Message text is never logged.

---

## Answered questions

1. **Linking:** the record's agent links a portal account with the same email (audited); only an admin unlinks.
2. Messages are **up to 2,000 characters**.
3. **No editing**; the sender **deletes within 15 minutes**.
4. **Either side starts**; a client or owner only with their assigned agent.
5. **Admins cannot read** conversations.
6. On reassignment the conversation **moves with the client or owner**, history included.
7. The portal **`/messages` page is built now**.
8. **Read receipts:** yes ("Seen").
9. **No bell per message**; one bell notification after **1 hour unread**, at most once per conversation per day.
10. Messages are **kept while the client or owner exists**.
