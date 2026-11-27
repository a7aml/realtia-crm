# Business Rules: Contracts

Source of truth for contracts. Defined by the project owner (Ahmed). Code that disagrees with this file is wrong; change this file first, then the code.

Status: rules given by the owner (2026-11-27). Decisions approved by the owner (2026-11-27).

---

## 1. Access

- Same as deals.md §1.
- The signed PDF is downloaded only by the deal agent or an admin.

## 2. Create

- Only when the deal has an `ACCEPTED` offer and no contract yet. The deal moves to `CONTRACT` automatically.
- Fields:
  - `type` (`SALE` / `RENTAL`, must match the deal);
  - `price` (default: the accepted offer amount);
  - `currency`;
  - `deposit` (optional);
  - `startDate`;
  - `endDate` (**required for `RENTAL`**, and must be after `startDate`);
  - `terms` (optional).

## 3. Status

```
SALE:   DRAFT → SENT → SIGNED → COMPLETED
RENTAL: DRAFT → SENT → SIGNED → ACTIVE → COMPLETED / TERMINATED (reason required) / EXPIRED
```

- `SIGNED` requires an uploaded signed PDF and `signedAt`. `SIGNED` makes the deal `WON`, with all the deal side effects (deals.md §4).
- **Rental queue jobs:**
  - `SIGNED` becomes `ACTIVE` on `startDate`;
  - `ACTIVE` becomes `EXPIRED` after `endDate`;
  - reminder records 60 and 30 days before `endDate` (an `AuditLog` row for now, until the Notifications module).
- Only `DRAFT` can be deleted. After `SENT`, a contract is never deleted.
- Edits are allowed only in `DRAFT`.

## 4. Private PDF storage

- `StorageService` gets private documents: Cloudinary authenticated (private) delivery.
- Allowed: **PDF only**, max **10 MB**. The real file type is checked from its first bytes (magic bytes).
- Saved as a `Document` (type `CONTRACT`, `isPrivate = true`) linked to the contract.
- Downloaded only through a short-lived signed URL (5 minutes), after the policy check. Never a public URL.

## Decisions

- **The PDF goes through the API** (multipart upload, multer from `@nestjs/platform-express`), so its first bytes can be checked. The API then sends it to Cloudinary as a private asset.
- **TERMINATED** is allowed from `SIGNED` or `ACTIVE`, with a reason.
- **COMPLETED** is a manual move: SALE `SIGNED → COMPLETED`, RENTAL `ACTIVE → COMPLETED`.
- The rental jobs run **once a day**.
- The contract **currency** must be the deal's currency (the default).
- The **signing date** is given by the agent and cannot be in the future.
- The PDF can be uploaded or **replaced while DRAFT or SENT**; the replaced file is removed from storage. After signing it is locked.
- Deleting a draft (or going back from CONTRACT) also removes its PDF.
- Every **download link** handed out is recorded in the `AuditLog`.
- The rental jobs run daily at **06:00 Singapore time**. The 60-day reminder is recorded only while more than 30 days remain, so a short lease gets the 30-day reminder alone. Reminders and automatic moves are recorded with no actor (the system).
- **Seed data**: seeded signed contracts have no PDF (demo data).

