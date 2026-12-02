# 0010. Realtime notifications over Socket.io and Redis

- Status: accepted
- Date: 2026-11-30
- Business rules: [docs/business/notifications.md](../business/notifications.md)

## Context

Notifications must reach an open tab without a reload (notifications.md §3), but many of them are created in the **worker** (offer expiry, contract reminders and expiry, exports, large reassignments), which has no socket server. A notification must also never be announced for a change that rolled back (§1).

## Decision

- **Rows in the change's transaction.** `NotificationsService.notify(tx, …)` writes the row in the caller's transaction, skipping the actor and inactive users. A `dedupeKey` with a unique `(userId, dedupeKey)` index makes a retried job notify once.
- **Signal after commit.** `TransactionRunner` gained `afterCommit(tx, hook)`: hooks run only after its transaction commits and are dropped on rollback. `notify` registers one that publishes the recipient's user id on the Redis channel `realtia:<env>:notifications` (the existing `ioredis` client; no new library). Jobs that notify use `TransactionRunner` instead of `prisma.$transaction`.
- **Socket.** `NotificationsGateway` (`@nestjs/websockets`, Socket.io) listens at `/api/socket.io`, so the web app's `/api` proxy and the access-token cookie (path `/api`) reach it. The cookie is verified at the handshake; only active staff connect, each joining the room `user:<id>`; foreign origins are refused; the server accepts no events from browsers.
- **No data over the socket.** Every API instance subscribes to the Redis channel and emits `notifications:changed` to that user's room; the tab refetches its list and count over HTTP, with the normal guards. Before emitting, the gateway checks the user is still active and otherwise disconnects their sockets.
- **Fallback.** While the socket is down, the web app polls the unread count and the latest notifications every 60 seconds.

Postgres `LISTEN/NOTIFY` would make the signal transactional by itself, but needs `pg` as a direct dependency; it was not chosen.

## Consequences

- Several API instances each relay the signal to their own sockets, so no Socket.io Redis adapter is needed. Long-polling behind a load balancer needs **sticky sessions**; production runs one API instance for now, and sticky sessions must be enabled before adding a second.
- Through the Next.js and Vercel rewrites the connection uses HTTP long-polling (websocket upgrades may not pass); it still delivers within a poll.
- Next.js redirects `/api/socket.io/` to drop the trailing slash, which the API needs. The client connects without it (`addTrailingSlash: false`) and a dedicated rewrite in `next.config.ts` puts it back.
- If Redis is down, notifications are still stored; tabs see them on their next 60-second check.
- e2e tests talk to the socket with the raw Engine.IO polling protocol, so the API needs no Socket.io client package.

## Update (messages, 2026-12-02)

- The same connection carries messages (docs/business/messages.md §4). The Redis signal is `<topic>:<userId>` with topic `notifications` or `messages`; the gateway emits `notifications:changed` or `messages:changed`. As before, no content travels over the socket.
- Portal users (clients and owners) may connect too; like staff, each joins only their own room. Who may read a conversation is checked on every HTTP request, not by socket rooms.
