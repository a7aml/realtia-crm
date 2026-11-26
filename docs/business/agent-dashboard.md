# Business Rules: Agent Dashboard

Source of truth for the agent's home dashboard. Defined by the project owner (Ahmed). Code that disagrees with this file is wrong; change this file first, then the code.

Status: definitions approved by the owner (2026-11-26).

---

## 1. Access

- Agents only, and only their **own** records: deals, viewings and clients assigned to their agent profile; tasks assigned to them; activities they logged. Admins have their own dashboard (admin.md §4).
- Read only. Nothing on the dashboard changes data.

## 2. Period

- The period filter is **This week**, **This month** or **This quarter** (default: this month), as calendar periods in the agency time zone (Asia/Singapore). Weeks start on Monday.
- Figures that change over time are compared with the **previous calendar period** of the same kind (last week, last month, last quarter).
- "Today" is the calendar day in Asia/Singapore.
- Money totals count the agency currency (SGD) only, as on the admin dashboard.

## 3. Summary

- **Today:** the number of the agent's viewings today (not cancelled) and of open tasks due today or overdue.
- **Active deals:** the expected value and number of the agent's open deals (`NEW`, `VIEWING`, `OFFER`, `NEGOTIATION`, `CONTRACT`) **right now**. A snapshot: no comparison with a previous period.
- **Viewings:** viewings completed in the period, plus requested or confirmed viewings still ahead in the period; compared with viewings completed in the previous period.
- **New leads:** clients assigned to the agent and created in the period; compared with the previous period.
- **Deals won:** number and final value of deals won in the period (by `closedAt`); value compared with the previous period.

## 4. Sections

- **Today's viewings:** time, listing (title, district, bedrooms, size, price), client name and the client's notes cut to 80 characters, status. Cancelled viewings are left out.
- **Tasks due today:** the agent's open tasks (`TODO`, `IN_PROGRESS`) due today or earlier, soonest first. **Category** is the record the task is linked to (Deal, Client, Property, Owner, or General). **Urgent** means `HIGH` priority or overdue.
- **Pipeline:** open deals by stage (`NEW` → `CONTRACT`) with count and expected value, and the three largest deals per stage. A deal's **next step** is the title of its earliest open task (empty when it has none).
- **Recent activity:** the agent's own logged activities (call, email, meeting, note, message, WhatsApp, SMS), newest first, with the record they concern.
- **Sales:** deals won and their value this calendar year, and the won value per month for the last six months (this month included). There is **no sales target** (decision 2026-11-26): it is not stored anywhere.
