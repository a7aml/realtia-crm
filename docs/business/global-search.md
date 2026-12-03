# Business Rules: Global Search

Source of truth for the search box in the top bar. Defined by the project owner (Ahmed). Code that disagrees with this file is wrong; change this file first, then the code.

Status: rules approved by the owner (2026-12-03). Open questions answered with the proposed defaults (2026-12-03).

---

## 1. Core rules

- One search box in the top bar finds **clients, owners, properties and deals** from anywhere in the app.
- It is for **staff** (agents and admins). Portal users have no global search.
- It never shows a record the user could not open from its list: the **same access rules** as the list pages (owners.md §1, properties.md §1, deals.md §1).
- It searches as you type: at least **2 characters**, results after a short pause (about 0.3 s). Letter case does not matter (accented letters are matched as typed, like every list search); a phone number matches with or without spaces, dashes or the +65 prefix (clients.md list search).
- Results come **grouped by type**, at most **5 per type**, best matches first. Each group ends with "View all" when there are more, opening that list page with the same search.
- Opening a result goes to the record's page. Keyboard: ⌘K / Ctrl+K opens the search, arrows move, Enter opens, Esc closes.

## 2. What is matched

| Type | Matched on | Shown |
|---|---|---|
| Client | name, email, phone | name, status, agent (admins) |
| Owner | name, email, phone | name, number of properties, agent (admins) |
| Property | title, address, postal code, district | title, status, price, "Shared" when another agent's |
| Deal | its property's title, its client's name | property · client, stage |

## 3. Who sees what

| Type | Agent | Admin |
|---|---|---|
| Clients, owners | Their own | All |
| Properties | Their own, and other agents' shared listings (`AVAILABLE`, `RESERVED`, `UNDER_OFFER`) | All |
| Deals | Their own, and deals on their listings (as on the deals page) | All |

- Deleted records are never found.
- Results link to the right page for the user (`/clients/…` for agents, `/admin/clients/…` for admins).

## 4. Records kept and limits

- Searches are **not** stored or audited (they would copy personal data into logs); the request log keeps only that a search was made, never the text.
- Search is rate limited per user (scalability rules §4: "strict limits on … search"): **60 searches a minute**; above that the box shows "Too many searches, wait a moment".
- Search uses the database's trigram indexes on names and titles (scalability rules §5), not unindexed `LIKE` on large tables.

---

## Answered questions

1. **Clients, owners, properties and deals** only; tasks, activities, documents and messages keep their own searches.
2. **5 results per type**, then "View all".
3. Fields **as in §2**.
4. **60 searches per minute per user.**
5. **No recent searches** are remembered.

## Build decisions

- The value of every `search` and `q` query parameter is replaced by `[REDACTED]` in the request logs, for all routes (the list pages' "View all" searches too).
- The 60-a-minute limit is counted per signed-in user in Redis by a guard on the search route (the global rate limiter runs before sign-in and counts per IP).
