# Business Rules: Owners

Source of truth for owners (landlords and sellers). Defined by the project owner (Ahmed). Code that disagrees with this file is wrong; change this file first, then the code.

Status: rules given by the owner (2026-11-26). Decisions approved by the owner (2026-11-26).

---

## 1. Access (same for clients, owners, properties and viewings)

- **Agent:** full create and edit on **their own** records only. Queries are scoped by the assigned agent in the repository.
- **Admin:** **read only** on all records (list, filter, detail). No create, edit or delete; admin write requests get `403`.
- Another agent's record answers `404`.
- Every write creates an `AuditLog` row.
- Access logic lives in a policy file per module (`owners.policy.ts`), never in controllers.

## 2. Fields

- `firstName`, `lastName` (required), `email` (optional), `phone` (optional), `type` (`SELLER`, `LANDLORD`, `BOTH`), `notes` (optional).
- **At least one of email or phone** is required.
- When an agent creates an owner, `assignedAgentId` is the current agent.

## 3. Duplicates are blocked

- The same email (case-insensitive) or the same phone (normalized to E.164) among **non-deleted** owners is refused with `OWNER_DUPLICATE`.
- This applies across the whole agency, not only the agent's own owners.
- The error never reveals the other record or its agent. The message is: the owner already exists, contact the admin.

## 4. Delete

- Soft delete (`deletedAt`), only if the owner has **no properties**. Otherwise `OWNER_HAS_PROPERTIES`.

## 5. Screens

- **Agent:**
  - list of own owners (search by name, email or phone; filter by type; pagination);
  - detail (contact, properties, activity placeholder);
  - create, edit, delete.
- **Admin:** list of all owners (with an agent filter) and detail. Read only.

## Decisions

- A phone number without a country code is treated as Singapore (+65). Phones are stored normalized to E.164.
- Soft-deleted properties do not block deleting an owner.
