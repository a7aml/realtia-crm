# Business Rules: Reassignment

Source of truth for moving an agent's work to another agent. Defined by the project owner (Ahmed). Code that disagrees with this file is wrong; change this file first, then the code.

Status: rules given by the owner (2026-11-27). Decisions approved by the owner (2026-11-27).

---

## 1. Access

- Admins only. Every endpoint is `@Roles(ADMIN)`; agents get `403`.

## 2. What moves

Movable roots are **clients** and **owners**. Deals and properties never move alone.

- **With a client** (to the new agent):
  - `client.assignedAgentId`;
  - the client's **open** deals (offers and contracts stay attached to the deal);
  - the client's **upcoming** viewings (`REQUESTED` / `CONFIRMED`, `scheduledAt` in the future);
  - **open** tasks linked to the client or to its moved deals.
  - the client's **conversation** (messages.md §2), with its history.
- **With an owner:**
  - `owner.assignedAgentId`;
  - their properties (`property.agentId`);
  - **open** tasks linked to the owner or those properties.
  - the owner's **conversation** (messages.md §2), with its history.
  - Deals on those properties do **not** move (they belong to the client's agent).
- **Stays with the old agent** (history): won and lost deals, completed and cancelled viewings, activities, commissions.

## 3. Rules

- The target agent must be `ACTIVE` and different from the current agent, or the request is refused with `REASSIGN_INVALID_TARGET`.
- Two modes:
  1. **Selected records:** a list of client ids and/or owner ids → target agent.
  2. **Move all from agent X:** every client and owner currently assigned to X (used for suspended agents).
- **Preview** (no changes): counts per type (clients, owners, properties, open deals, upcoming viewings, open tasks), and the viewing **conflicts** (a moved viewing overlaps the target agent's calendar).
- **Confirm:** carries the preview's snapshot and a decision per conflict: `KEEP` or `CANCEL` (cancel reason "Reassigned"). If the data changed since the preview, the request is refused with `REASSIGN_PREVIEW_STALE` (preview again).
- Everything runs in **one transaction** for normal sizes. Above **500 records**, it runs as a BullMQ job: the request returns a job id, a status endpoint shows the progress, each batch is atomic, there is a clear final report, and the job is idempotent.
- **AuditLog:** one summary entry (from, to, mode, counts) and one entry per moved root.
- **Notifications** to both agents: placeholder (an audit row only) until the Notifications module exists.

## 4. Suspended agents

- Suspending does **not** force a reassignment.
- An admin "Unassigned work" view lists `SUSPENDED` agents who still own open records, with counts and a "Reassign" button that opens mode 2 prefilled.
- The admin dashboard shows a warning badge when such records exist.

## 5. Screens

- Agent detail page: a "Reassign records" action.
- Admin clients and owners lists: multi-select → "Reassign".
- The reassign sheet: choose the target agent → preview counts → resolve conflicts → confirm → result summary.

## Decisions

- **Tasks that move:** only open tasks (`TODO`, `IN_PROGRESS`) assigned to the old agent; tasks assigned to someone else stay as they are.
- A selected record that **already belongs to the target agent** is refused with `REASSIGN_INVALID_TARGET`, naming the record.
- **Unassigned work** is its own page, `/admin/unassigned-work`, linked from the dashboard badge and the admin navigation.
- **Open records** of a suspended agent are as in admin.md §5: clients `LEAD`/`ACTIVE`, owners and properties not deleted, open deals.
