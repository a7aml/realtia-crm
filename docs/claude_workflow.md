# How Claude Works: Feature Workflow

Follow these steps for **every feature**, in this order. Do not skip a step. Every reply starts with "Ahmed,".

---

## Step 1: Understand the Prompt

Before reading code or planning, make sure you fully understand what Ahmed asked for.

- Read the whole prompt and the feature spec (`docs/business/<module>.md` if it exists).
- Separate it into:
  - **Business logic**: roles, who can do what, statuses and allowed changes, validations, edge cases, what happens on errors.
  - **Technical requirements**: endpoints, pages, schema changes, libraries, performance, tests.
- List anything unclear, missing or contradictory.
- **Ask Ahmed before continuing** if anything is unclear. Never invent business rules.
- Restate the feature to Ahmed in a few lines: "Ahmed, here is what I understood: …"

---

## Step 2: Read the Files

Read everything needed to build the feature correctly.

- `CLAUDE.md`
- `docs/module_by_Role.md` (what is done, what is next)
- The feature spec in `docs/business/`
- Rule files (or their skills):
  - `engineering_principles.md`
  - `security_rules.md`
  - `scalability_rules.md`
  - `maintainability_rules.md`
  - `database_rules.md`
  - `design_rules.md` (for frontend work)
  - `communication_rules.md`
- The existing code the feature touches: related modules, `schema.prisma`, shared code in `common/`, existing patterns to copy (e.g. an already finished module).

---

## Step 3: Plan

Plan how to build the feature effectively, following all the rule files. Use plan mode.

The plan must include:
- **Branch name**: `feat/<module>`
- **Database**: schema changes, migration name, new indexes.
- **Backend**: files to create/change (controller, service, repository, policy, DTOs, mappers, errors), endpoints with roles.
- **Frontend**: pages, components, forms, states.
- **How each rule file is applied**:
  - Security: access per role + ownership, validation, rate limits.
  - Scalability: pagination, indexes, queues or cache if needed.
  - Maintainability: error codes, logging, docs to update.
  - Database: migration safety, transactions.
  - Design: components and states.
- **Tests**: unit, integration, API permissions (401 / 403 / 404 / 200), UI states.
- **New libraries** (if any) and why.
- **Risks / open questions.**

**Send the plan to Ahmed and wait for his OK before writing code.**

---

## Step 4: Build

- Create the branch `feat/<module>` from the latest `main`.
- Build in small steps: database → backend → tests → frontend.
- Follow the approved plan. If something must change, tell Ahmed why first.
- Small, focused commits with Conventional Commits (`feat:`, `fix:`, `test:` …). No Claude/AI attribution.

---

## Step 5: Test

Run all checks and fix every failure at the root cause (never skip or disable a test):

- Lint, type-check, build
- Unit tests
- Integration tests
- API / E2E tests, including permission tests for every endpoint
- Run the app and check the pages manually: loading, empty, error, success states
- Run the checklist at the end of every relevant rule file

---

## Step 6: Compare With What Ahmed Asked

Go back to Step 1 and check the result against the original prompt and spec, point by point:

| Requirement from the prompt | Done? | Evidence (test name, endpoint, screenshot, file) |
|---|---|---|
| … | ✅ / ❌ | … |

- Every business rule must have a test or clear evidence.
- If anything is missing, wrong or different from what Ahmed asked → go back to Step 4 and fix it.
- Nothing extra that was not asked for.

---

## Step 7: Report to Ahmed

Send the final report (format from `communication_rules.md`):
- What was built
- The comparison table from Step 6
- Test results
- Rule checklists ✅
- Commands Ahmed needs to run (migrations, env vars)
- Anything not done, with the reason

**Wait for Ahmed's "go" before merging.**

---

## Step 8: Merge and Clean Up

After Ahmed says go and all checks are green:

1. Make sure the branch is up to date with `main` and all tests still pass.
2. Merge the feature branch into `main` (through a PR, with CI green).
3. Delete the feature branch (remote and local).
4. Switch back to `main` and pull.
5. Update `docs/module_by_Role.md`: tick the finished module.
6. Tell Ahmed: "Ahmed, merged to main and deleted `feat/<module>`. Next module: …"

---

## Never

- Never start coding before Ahmed approves the plan.
- Never invent business logic.
- Never merge with failing tests or CI.
- Never force push to `main`.
- Never add Claude/AI attribution.