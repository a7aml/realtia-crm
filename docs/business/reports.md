# Business Rules: Reports and CSV Export

Source of truth for reports and exports. Defined by the project owner (Ahmed). Code that disagrees with this file is wrong; change this file first, then the code.

Status: rules given by the owner (2026-11-28). Decisions approved by the owner (2026-11-28).

---

## 1. Core rule

- One shared reporting layer serves **both** the admin dashboard and the reports, so their numbers never disagree. Tests check that dashboard KPIs equal report totals for the same filters.
- All aggregation happens in the database, never by loading rows into the application.
- Filters on every report: period (This month, Last month, This quarter, This year, Custom), agent (admin only), deal type (sale/rent). Periods are in Asia/Singapore time.
- Results are cached in Redis (short TTL, keyed by report, filters and scope).

## 2. Access

- Admins see all agents. An agent sees **only their own data**: no agency totals, no agent filter.
- The agent performance report is admin only.

## 3. Reports

1. **Sales:** won deals and revenue by month, sale vs rent, average deal value, table of won deals.
2. **Pipeline:** open deals by stage (count and value); **stuck deals** = open deals with no stage change for ≥ 14 days (threshold from config); lost deals by reason.
3. **Agent performance** (admin only): per agent — deals won, revenue, win rate, average days to close (createdAt → closedAt), viewings completed, viewing → deal conversion, commission earned.
4. **Lead sources:** per source — new clients, deals won, conversion rate, revenue.
5. **Listings:** per property — days on market (publishedAt → now or closing), viewings, offers, status; highlight "≥ 5 viewings and 0 offers".
6. **Viewings:** total, completed, cancelled, no-show rate, average rating, by weekday and hour.
7. **Commissions:** by agent and status, paid in the period (agent: own only).

- Each report page: chart(s) on top, a table below (sortable, paginated), a filters bar, and loading, empty and error states (design_rules.md).
- Routes: `/admin/reports/*` and `/reports/*` (agent).

## 4. CSV export

- "Export CSV" on each report table, with the current filters and the user's scope.
- **Flow:** a request creates an Export record (`QUEUED`) → a BullMQ job builds the CSV in batches (cursor pagination) → uploads a **private** file through `StorageService` → status `READY` (or `FAILED` with an error code) → download through a short-lived signed URL (5 minutes) after an ownership check.
- **Exports page** (`/exports` and `/admin/exports`): report name, filters summary, status, rows, created at, download button; status refreshes on its own.
- **Export record:** id, userId, reportType, filters (JSON), status, rowCount, storageKey, error, createdAt, completedAt, expiresAt.
- Files are **deleted after 7 days** by a repeatable cleanup job (storage removed, export marked `EXPIRED`). Idempotent.
- **Safety:**
  - CSV injection: cells starting with `=`, `+`, `-`, `@`, tab or carriage return get a leading single quote; commas, quotes and newlines are quoted; UTF-8 with a BOM for Excel.
  - At most **100,000 rows**, else `EXPORT_TOO_LARGE` (narrow the filters).
  - Rate limit: **5 exports per hour per user**.
  - The job checks the role and agent scope again; stored filters are never trusted blindly.
  - Money as plain numbers with a currency column; dates as ISO 8601 in Asia/Singapore time.
- A user sees and downloads **only their own** exports; an admin's exports list also shows only their own.

## Decisions

- **Win rate** = won ÷ (won + lost), for deals closed in the period (as on the admin dashboard).
- **Average days to close** = average of (closedAt − createdAt) for deals won in the period.
- **Viewing → deal conversion** = client + listing pairs with a completed viewing in the period that also have a deal on that pair ÷ all such pairs.
- **Lead source conversion** = deals won in the period ÷ new clients in the period, for that source (lead-sources.md).
- **Listings** in a period = listings live at some point in it (published before its end, not closed before its start); drafts are left out. Days on market = publishedAt → closing date, or → now. The deal type filter is the listing type.
- **Viewings** are counted by scheduled date. **No-show rate** = no-shows ÷ (completed + no-shows). Weekdays and hours are in Asia/Singapore time.
- **Commissions** report: by agent and status for commissions won in the period, plus a separate "paid in the period" total by payment date.
- The CSV is written in batches of 2,000 rows to a temporary file, then uploaded once (the 100,000-row cap keeps it small).
- The export rate limit counts the exports a user requested in the last hour (`EXPORT_RATE_LIMITED`).
- Report caches live 60 seconds, like the dashboard.
