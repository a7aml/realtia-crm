# Business Rules: Documents

Source of truth for files attached to records. Defined by the project owner (Ahmed). Code that disagrees with this file is wrong; change this file first, then the code.

Status: rules approved by the owner (2026-11-30). Open questions answered with the proposed defaults (2026-11-30).

---

## 1. Core rules

- A document is a file attached to **one record**: a client, an owner, a property or a deal. Signed contract PDFs stay in the Contracts module (contracts.md §4) and are listed here read only.
- Every document is **private**: stored with authenticated delivery and downloaded only through a short-lived signed link (5 minutes), after an access check (storage.md).
- **Types:** Identity, Contract, Floor plan, Title deed, Financial, Other.
- **Files:** PDF, JPG, PNG or WEBP; max **10 MB**; the real type is checked from the file's first bytes; the file goes through the API (like contract PDFs). The stored name is random; the original file name is kept for display only.
- At most **50 documents** per record.

## 2. Who can do what

| Action | Agent | Admin |
|---|---|---|
| Upload to a record | Records they own (their clients, owners, properties, deals) | Any record |
| See and download | Records they can read, except **sensitive** documents (below) on another agent's record | All |
| Rename, change type | Documents they uploaded, on records they own | All |
| Delete | Documents they uploaded, on records they own | All |

- **Sensitive types:** Identity, Title deed, Financial. Only the record's agent and admins see them, even when other agents can read the record (e.g. another agent's listing).
- Floor plans on a property are visible to every agent who can see the listing.
- Reassigning a record moves its documents with it (they belong to the record, not the agent).

## 3. Screens

- **Record pages** (client, owner, property, deal): a Documents section with upload (drag and drop or choose a file, then pick the type), list (name, type, size, uploaded by, date), download, rename, change type, delete.
- **Documents page:** `/documents` (agent: documents on their own records) and `/admin/documents` (admin: all). Filters: type, record type, agent, uploaded by, date; search by file name; sorted newest first; paginated.

## 4. Deleting

- Delete is a soft delete: the document disappears at once; the file is removed from storage after **30 days** by a daily job (so a mistake can be undone by an admin within that time).
- Deleting a client, owner, property or deal (where allowed) soft-deletes its documents the same way.

## 5. Records kept

- Every upload, rename, type change, delete and restore writes an `AuditLog` row.
- Every **download** of a sensitive document writes an `AuditLog` row `document.downloaded` (security rules §13: access to private documents).
- File contents are never logged.

## Decisions

- An admin can restore a deleted document within the 30 days, from the admin documents page ("Deleted" filter).
- Uploads are rate limited like other uploads (`UPLOAD_RATE_LIMIT_PER_MINUTE`).
- No virus scanning in this module (none available in the stack); only allowed types are accepted and files are never opened on the server.
- Admins may upload, rename, change type and delete documents on any record (§2), although they are read only on the records themselves.
- Signed contract PDFs keep the Contracts module's rule (contracts.md §4): only the deal agent and admins see them; the listing agent of a deal never does.
- An agent's `/documents` page lists the records they own; documents of records they only read (shared listings, deals on their listing) are shown on those records' pages.
- The daily purge runs at 05:00 agency time: it removes the file from storage, then the row.
- Downloads of signed contract PDFs through this module are audited too (`document.downloaded`), as Contracts audits every link.
- **Demo documents** (seed data) are static sample files served by the web app (`apps/web/public/demo/documents`, each marked "SAMPLE"); their storage keys start with `demo/` and are never sent to Cloudinary. The access check before the download link still applies.

## Answered questions

1. The sensitive types are **Identity, Title deed and Financial**; other agents **never** see them.
2. **No Word or Excel** files: PDF, JPG, PNG and WEBP only.
3. When a client's data is deleted on request (PDPA), their Identity documents are **deleted for good at once**, not after 30 days.
