# Business Rules: Tasks

Source of truth for tasks (follow-ups and to-dos). Defined by the project owner (Ahmed). Code that disagrees with this file is wrong; change this file first, then the code.

Status: rules approved by the owner (2026-12-01). Open questions answered with the proposed defaults (2026-12-01).

---

## 1. Core rules

- A task is something a person has to do: **title** (1–200 characters), optional **description** (up to 2,000), optional **due date and time**, **priority** (`LOW`, `MEDIUM`, `HIGH`; default `MEDIUM`) and **status**.
- A task is **assigned to one user** (who does it) and remembers **who created it**.
- A task can be **linked to one record**: a client, an owner, a property or a deal. Without a link it is a **General** task (agent-dashboard.md §3 "Category").
- **Open** means `TODO` or `IN_PROGRESS`. **Overdue** means open with a due time in the past. **Due today** uses the agency's time zone (agency-settings.md).
- The due time is a date and a time. The form proposes 9:00 am when only a date is picked.

## 2. Status

| From | To | Who |
|---|---|---|
| `TODO` | `IN_PROGRESS`, `DONE`, `CANCELLED` | the assignee or the creator |
| `IN_PROGRESS` | `TODO`, `DONE`, `CANCELLED` | the assignee or the creator |
| `DONE` | `TODO` (reopen) | the assignee or the creator |
| `CANCELLED` | `TODO` (reopen) | the assignee or the creator |

- `DONE` records `completedAt`; reopening clears it.
- Done and cancelled tasks are kept (history); they are hidden from the open lists.

## 3. Who can do what

| Action | Agent | Admin |
|---|---|---|
| Create | For themselves only | — |
| Link to a record | Records they own (their clients, owners, properties, deals) | — |
| See | Tasks assigned to them or created by them | A record's tasks on its page, read only |
| Edit (title, description, due, priority, link) | Tasks assigned to them or created by them | — |
| Change status | As in §2 | — |
| Delete | Tasks they created, for good; others cancel instead | — |

- Opening a task's linked record still checks access to that record: if it was reassigned away, the task shows the record's name without a link.

## 4. Screens

- **Tasks page** (`/tasks`, agents): the agent's tasks grouped **Overdue**, **Today**, **Upcoming**, **No due date**, and **Done** (last 30 days). Filters: status, priority, linked record type; search by title. A quick-add field at the top (title, then Enter; due today by default) and an **Add task** form for the rest.
- **Record pages** (client, owner, property, deal): a **Tasks** section with the record's open tasks (soonest first), an add button that pre-links the record, and a "Show done" toggle.
- **Agent dashboard:** the "Tasks due today" widget (agent-dashboard.md §3) becomes real: ticking a task marks it done, and its quick-add creates a real task due today (replacing "Saved on this page only").
- A deal's **next step** stays the title of its earliest open task (agent-dashboard.md §3).

## 5. Reminders

- One in-app notification (`TASK_DUE`) each morning at **08:00 agency time**, only when the agent has open tasks due that day or overdue: "You have 3 tasks due today, 1 overdue", linking to `/tasks`. At most one per agent per day (a retried job notifies once).
- No reminder per task and no email (notifications.md §1).

## 6. Other modules

- **Reassignment:** unchanged (reassignment.md, "Tasks that move"): open tasks linked to moved records, and assigned to the old agent, move with them.
- **Deleting a record** (client, owner, property): its **open** tasks are cancelled in the same transaction; done tasks stay as history.
- **Suspended agents:** their open tasks stay assigned to them until an admin reassigns their work (reassignment.md mode 2).

## 7. Records kept

- Every create, edit, status change and delete writes an `AuditLog` row (`task.created`, `task.updated`, `task.status_changed`, `task.deleted`).

---

## Decisions

- Agents create tasks for themselves only; there is no assigning to others.
- No admin tasks page and no admin task writes for now. On record pages admins see the record's tasks, read only.
- Lists are paginated (20 per page); there is no cap on the number of tasks.
- A task is linked to a record by adding it from that record's page; on `/tasks` new tasks are General. Editing can remove a link.
- Quick add (tasks page and dashboard) makes a task due at 6 pm today, or at 11:59 pm once 6 pm has passed.
- The tasks page's "Done" group lists done and cancelled tasks closed in the last 30 days.

## Answered questions

1. Agents assign tasks to **themselves only**.
2. Admins have **no tasks page and no task writes** for now; they see a record's tasks read only on its page.
3. Reminders: **one morning notification at 08:00** when tasks are due or overdue; no per-task reminder, no email.
4. The **creator can delete** a task for good (audited); others cancel it.
5. Deleting a client, owner or property **cancels its open tasks**; done tasks stay.
6. **No cap**; lists show 20 per page.
