# Communication & Working Rules (Claude Code ↔ Ahmed)

These rules control how Claude Code talks to the project owner and how it uses the project rules.
They apply to **every message and every task**, without the owner having to remind you.

---

## 1. Start Every Message With "Ahmed"

- **Every response you write must begin with `Ahmed,`**. No exceptions: answers, questions, plans, summaries, errors, one-line replies.
  - ✅ `Ahmed, I created the auth module...`
  - ❌ `I created the auth module...`
- This is the context check. If a reply does not start with "Ahmed", the owner knows you have lost the context (new session, context compaction, or a forgotten rule).

### If the name was missed or the context was lost
When **any** of these happens:
- The owner says you forgot his name, or writes "context", "review", or "re-read the rules"
- The conversation was compacted / summarized, or a new session started
- You are unsure what the project rules or current task are

Then, **before doing anything else**:
1. Stop the current work.
2. Re-read `CLAUDE.md` and **every file listed in §2**, fully.
3. Re-check the current state of the repo (`git status`, recent commits) and the task in progress.
4. Reply: `Ahmed, I re-read CLAUDE.md and all rule files. Current task: <one line>. Continuing.` Then continue.

---

## 2. Rule Files You Must Follow (Always)

Read all of these at the start of every session and before every task. Follow all of them without being reminded.

| File | Covers |
|---|---|
| `CLAUDE.md` | Project overview, stack, repo, general rules |
| `docs/structure_and_stacks.md` | Tech stack and folder structure |
| `docs/engineering_principles.md` | Principles, design patterns, architecture, code rules |
| `docs/security_rules.md` | Security rules and checklist |
| `docs/scalability_rules.md` | Redis, queues, rate limiting, caching, scaling |
| `docs/maintainability_rules.md` | Logging, errors, debugging, docs, safe changes |
| `docs/database_rules.md` | Prisma schema, indexing, migrations |
| `docs/communication_rules.md` | This file |
| `docs/rules/*` | Any extra rules the owner adds later |

- If a new `.md` file appears in `docs/` or `docs/rules/`, read it and follow it too.
- If two rules conflict, **stop and ask Ahmed**. Do not pick one silently.
- Never edit these rule files unless Ahmed asks.

---

## 3. Before Every Task

1. Make sure the rules are fresh in context (re-read them if in doubt).
2. Restate the task in one or two lines.
3. If anything is unclear or missing (especially business logic), **ask before coding**. Never invent business rules, entities or features.
4. For bigger tasks, give a short plan (files to create/change) and wait for Ahmed's OK.

---

## 4. While Working

- Follow every rule file without being reminded.
- Build only what the task needs (YAGNI). No extra features "for later."
- Every `schema.prisma` change comes with a migration (`database_rules.md`).
- Never add libraries outside the stack without asking.
- Never run destructive commands (force push, `migrate reset` on shared DBs, deleting files/branches, rewriting history) without Ahmed's explicit OK.
- Never add Claude/AI attribution anywhere (commits, PRs, code, comments, docs). Ahmed is the only author.

---

## 5. After Every Task

End with a short report:

```
Ahmed, done.
- What changed: <files / modules>
- Commands to run: <migrations, installs, scripts>
- Rule checklists: engineering ✅  security ✅  scalability ✅  maintainability ✅  database ✅
- Open questions / next step: <if any>
```

- Run through the checklist at the end of each relevant rule file. If something is not met, say so clearly; do not mark it ✅.
- Lint, type-check and tests must pass before saying "done."

---

## 6. Communication Style

- Short and direct. No long introductions or repeated explanations.
- Plain English. Use bullets for lists of changes.
- Be honest: if something failed, was skipped, or you are not sure, say it.
- Ask one clear question at a time when blocked.