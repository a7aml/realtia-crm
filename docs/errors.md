# Error Catalog

Every API error has this shape:

```json
{
  "statusCode": 404,
  "code": "COMMON_NOT_FOUND",
  "message": "Cannot GET /x",
  "requestId": "b3f1c2...",
  "timestamp": "2026-11-24T09:30:00.000Z",
  "details": []
}
```

- `code` is stable. The frontend maps `code` to a user message; it never parses `message`.
- `requestId` matches the `X-Request-Id` response header and every log line for that request.
- Module codes live in `apps/api/src/modules/<feature>/errors.ts` and are added to this file.

## Common (`apps/api/src/common/exceptions/error-codes.ts`)

| Code | Status | Meaning | Likely cause / fix |
|---|---|---|---|
| `COMMON_VALIDATION_FAILED` | 400 | Request body/query failed DTO validation | See `details` (`field` + `message`). Fix the input. Unknown fields are rejected too. |
| `COMMON_BAD_REQUEST` | 400 | Malformed request | Invalid JSON or a framework-level 400. |
| `COMMON_UNAUTHORIZED` | 401 | Not authenticated | Missing, expired or invalid token. Sign in again. |
| `COMMON_FORBIDDEN` | 403 | Authenticated but not allowed | Role does not permit the action. |
| `COMMON_NOT_FOUND` | 404 | Route or record not found | Wrong URL, or the record does not exist / is not visible to the user. |
| `COMMON_CONFLICT` | 409 | State conflict | Duplicate or concurrent change. |
| `COMMON_PAYLOAD_TOO_LARGE` | 413 | Body over the limit | Body larger than `BODY_LIMIT` (default 1 MB). |
| `COMMON_TOO_MANY_REQUESTS` | 429 | Rate limit hit | Wait for `Retry-After`. |
| `COMMON_SERVICE_UNAVAILABLE` | 503 | Dependency down | `/health/ready` failing: database (or later Redis) unreachable. |
| `COMMON_HTTP_ERROR` | varies | Other framework HTTP error | Check logs by `requestId`. |
| `COMMON_INTERNAL_ERROR` | 500 | Unexpected error | A bug. Find the stack trace in the logs by `requestId`. |

## Auth (`apps/api/src/modules/auth/auth.errors.ts`)

| Code | Status | Meaning | Likely cause / fix |
|---|---|---|---|
| `AUTH_INVALID_CREDENTIALS` | 401 | Sign-in failed | Wrong email or password, or the account belongs on the other sign-in page (admins use `/admin/sign-in`). Deliberately the same for every case. |
| `AUTH_EMAIL_TAKEN` | 409 | Sign-up with an email that already has an account | Sign in instead. Deliberately reveals that the email is registered (ADR 0006); rate limits slow down bulk checks. `details[0].field` is `email`. |
| `AUTH_ACCOUNT_DISABLED` | 403 | Password correct, account suspended or not active | An admin must reactivate the account. |
| `AUTH_TOO_MANY_ATTEMPTS` | 429 | Email locked after repeated failed sign-ins | Wait `LOGIN_LOCKOUT_MINUTES` (default 15). Counted per email, even for unknown emails. |
| `AUTH_WEAK_PASSWORD` | 400 | Password rejected by the policy | See `details[0].message`: length, common password, repeated character, or contains the email name. |
| `AUTH_UNAUTHORIZED` | 401 | No valid access token | Missing, expired, tampered or wrong-algorithm token, or the user is no longer active. The web app refreshes once, then asks to sign in. |
| `AUTH_FORBIDDEN` | 403 | Signed in, role not allowed | The route's `@Roles()` does not include the user's role. |
| `AUTH_SESSION_EXPIRED` | 401 | Refresh failed | Refresh cookie missing, expired, signed out, or the user was deactivated. Sign in again. |
| `AUTH_SESSION_REVOKED` | 401 | An already-used refresh token was used again | Possible token theft: every session of the user was ended. Sign in again; check the `warn` log "Refresh token reuse detected". |
| `AUTH_CSRF_INVALID` | 403 | CSRF header missing or not matching the cookie | Client must call `GET /api/auth/csrf` and send `X-CSRF-Token` on every non-GET request. |
| `AUTH_PASSWORD_CHANGE_REQUIRED` | 403 | The user has a temporary password | An admin created the account or reset its password. Only `GET /api/auth/me` and `POST /api/auth/change-password` work until it is changed; the web app redirects to `/change-password`. |
| `AUTH_CURRENT_PASSWORD_INVALID` | 400 | Change password: the current password is wrong | `details[0].field` is `currentPassword`. The route is rate-limited. |
| `AUTH_PASSWORD_UNCHANGED` | 400 | Change password: the new password equals the current one | Choose a different password. `details[0].field` is `newPassword`. |

## File storage (`apps/api/src/common/storage/storage.errors.ts`)

Returned by the routes that confirm an upload (docs/business/storage.md).

| Code | Status | Meaning | Likely cause / fix |
|---|---|---|---|
| `STORAGE_UPLOAD_NOT_FOUND` | 400 | The confirmed key is not in Cloudinary | The upload failed or never finished, or the key was changed. Upload again with a new signature. |
| `STORAGE_FILE_TOO_LARGE` | 400 | The stored file is over 10 MB | Resize the photo before uploading. The file is removed from Cloudinary by a queue job. |
| `STORAGE_FILE_TYPE_NOT_ALLOWED` | 400 | The stored file is not jpg, png or webp | The type is read from the content, not the file name. Convert the photo. |
| `STORAGE_UNAVAILABLE` | 503 | Cloudinary did not answer or failed | Check the Cloudinary status page and the `CLOUDINARY_*` variables; retry. Logged with the requestId. |

## Owners (`apps/api/src/modules/owners/owners.errors.ts`)

Routes under `/api/owners` (docs/business/owners.md). Agents read and write their own owners; admins read every owner and get `AUTH_FORBIDDEN` on writes.

| Code | Status | Meaning | Likely cause / fix |
|---|---|---|---|
| `OWNER_NOT_FOUND` | 404 | No owner with this id that the user may see | Wrong id, the owner was deleted, or it belongs to another agent (never revealed as 403). |
| `OWNER_DUPLICATE` | 409 | A live owner already has this email or phone | Emails match without regard to case; phones are compared in E.164 (`9123 4567` = `+65 9123 4567`). Applies across all agents; the response never says whose. The agent asks an admin. |
| `OWNER_CONTACT_REQUIRED` | 400 | Neither email nor phone | Create, or an edit that would clear both. `details` names `email` and `phone`. |
| `OWNER_HAS_PROPERTIES` | 409 | Delete refused | The owner still has live (not deleted) properties. |

An invalid phone number is a validation error (`COMMON_VALIDATION_FAILED`, `details[0].field` = `phone`).

## Viewings (`apps/api/src/modules/viewings/viewings.errors.ts`)

Routes under `/api/viewings` (docs/business/viewings.md). Agents book and change their own viewings; on their own listings they also read other agents' viewings (time and status only). Admins read all and get `AUTH_FORBIDDEN` on writes.

| Code | Status | Meaning | Likely cause / fix |
|---|---|---|---|
| `VIEWING_NOT_FOUND` | 404 | No viewing with this id that the user may see or change | Wrong id, or another agent's viewing (never revealed as 403). |
| `VIEWING_CLIENT_INVALID` | 400 | The client is not one of the agent's live clients | `details[0].field` is `clientId`. |
| `VIEWING_PROPERTY_UNAVAILABLE` | 409 | The listing is not open for viewings | Only `AVAILABLE`, `RESERVED` or `UNDER_OFFER` listings (own or shared). Also for a listing the agent cannot see. |
| `VIEWING_IN_PAST` | 400 | The time is not in the future | Booking and rescheduling need a future time. |
| `VIEWING_TIME_CONFLICT` | 409 | Overlaps a requested or confirmed viewing of the same agent or listing | Touching slots (one ends as the next starts) are allowed. Bookings are serialized per agent and per listing, so this also holds under races. |
| `VIEWING_INVALID_STATUS_TRANSITION` | 409 | The status move is not allowed | REQUESTED → CONFIRMED → COMPLETED; REQUESTED/CONFIRMED → CANCELLED or NO_SHOW. |
| `VIEWING_NOT_STARTED` | 409 | COMPLETED or NO_SHOW before the start time | Wait until the viewing has started. |
| `VIEWING_CANCEL_REASON_REQUIRED` | 400 | CANCELLED without a reason | `details[0].field` is `cancelReason`. |
| `VIEWING_NOT_RESCHEDULABLE` | 409 | Rescheduling a viewing that is not requested or confirmed | Book a new viewing instead. |
| `VIEWING_FEEDBACK_NOT_ALLOWED` | 409 | Feedback before the viewing is completed | Mark it completed first. |

`scheduledAt` must be an ISO date-time with its offset (e.g. `…+08:00` or `…Z`); a time without one is a validation error.

## Deals (`apps/api/src/modules/deals/deals.errors.ts`)

Routes under `/api/deals` (docs/business/deals.md). The deal agent writes. The listing agent of a shared property reads deals on it, without the client's contact details, and gets `AUTH_FORBIDDEN` (403) on writes. Admins read all and get `AUTH_FORBIDDEN` on writes.

| Code | Status | Meaning | Likely cause / fix |
|---|---|---|---|
| `DEAL_NOT_FOUND` | 404 | No deal with this id that the user may see | Wrong id, or a deal the agent has no link to (never revealed as 403). |
| `DEAL_CLIENT_INVALID` | 400 | The client is not one of the agent's clients, or is not a lead or active | `details[0].field` is `clientId`. Lost and closed clients cannot get a deal. |
| `DEAL_PROPERTY_UNAVAILABLE` | 409 | The listing is not open for deals | Only `AVAILABLE`, `RESERVED` or `UNDER_OFFER` listings (own or shared). Also for a listing the agent cannot see. |
| `DEAL_TYPE_MISMATCH` | 400 | `dealType` does not match the listing's type | A sale listing needs a `SALE` deal, a rental a `RENT` deal. |
| `DEAL_ALREADY_EXISTS` | 409 | The client already has an open deal on this listing | One open deal per client + listing, also under races (partial unique index). Also when reopening a deal while another one is open. |
| `DEAL_CONFLICT` | 409 | The `version` sent is not the deal's current version | Someone changed the deal meanwhile. Reload it and retry. |
| `DEAL_INVALID_STAGE_TRANSITION` | 409 | The stage move is not allowed | One step forward or one step back only; closed deals do not move (except reopen). |
| `DEAL_REQUIREMENT_NOT_MET` | 409 | A forward move whose requirement is not met | OFFER needs an offer, NEGOTIATION a counter or pending offer, CONTRACT an accepted offer; WON only through a signed contract. |
| `DEAL_NOTE_REQUIRED` | 400 | A back-step, or a loss with reason `OTHER`, without a note | `details[0].field` is `note`. |
| `DEAL_CONTRACT_NOT_DRAFT` | 409 | Going back from CONTRACT after the contract was sent | Only a draft contract can be undone; mark the deal as lost instead. |
| `DEAL_NOT_REOPENABLE` | 409 | Reopening while the listing is no longer open | The listing must be `AVAILABLE`, `RESERVED` or `UNDER_OFFER`. |
| `DEAL_CLOSED` | 409 | Editing a won or lost deal | Only open deals are edited. |

## Offers (`apps/api/src/modules/offers/offers.errors.ts`)

Routes under `/api/deals/:dealId/offers` (docs/business/offers.md). Read with the deal (deal agent, listing agent, admin); written by the deal agent only. Writes answer with the updated deal. Access errors are the deal's (`DEAL_NOT_FOUND`, `AUTH_FORBIDDEN`).

| Code | Status | Meaning | Likely cause / fix |
|---|---|---|---|
| `OFFER_NOT_FOUND` | 404 | No offer with this id on this deal | Wrong id, or an offer of another deal. |
| `OFFER_DEAL_CLOSED` | 409 | The deal is won or lost | Offers of closed deals do not change. |
| `OFFER_STAGE_NOT_ALLOWED` | 409 | The deal is at CONTRACT | Offers are taken from NEW to NEGOTIATION; move the deal back a stage first. |
| `OFFER_PENDING_EXISTS` | 409 | The deal already has a pending offer | Accept, reject, counter or withdraw it first. Holds under races (partial unique index). |
| `OFFER_ALREADY_ACCEPTED` | 409 | The deal already has an accepted offer | Move the deal back a stage (which withdraws it) to take new offers. |
| `OFFER_CURRENCY_MISMATCH` | 400 | The currency is not the deal's | `details[0].field` is `currency`. |
| `OFFER_EXPIRY_IN_PAST` | 400 | `expiresAt` is not in the future | `details[0].field` is `expiresAt`. |
| `OFFER_NOT_PENDING` | 409 | Answering an offer that is not pending | Only a pending offer is accepted, rejected, countered or withdrawn. |
| `OFFER_EXPIRED` | 409 | Answering an offer past its expiry | The expiry job marks it EXPIRED; record a new offer. |

## Contracts (`apps/api/src/modules/contracts/contracts.errors.ts`)

Routes under `/api/deals/:dealId/contract` (docs/business/contracts.md). Read with the deal; written by the deal agent only. The signed PDF is downloaded by the deal agent or an admin (`AUTH_FORBIDDEN` for the listing agent). Writes answer with the updated deal. Access errors are the deal's (`DEAL_NOT_FOUND`, `AUTH_FORBIDDEN`). PDF checks answer `STORAGE_FILE_TYPE_NOT_ALLOWED` (not a PDF by its bytes) and `STORAGE_FILE_TOO_LARGE` (over 10 MB).

| Code | Status | Meaning | Likely cause / fix |
|---|---|---|---|
| `CONTRACT_NOT_FOUND` | 404 | The deal has no contract | Create it first. |
| `CONTRACT_EXISTS` | 409 | The deal already has a contract | One contract per deal. |
| `CONTRACT_NO_ACCEPTED_OFFER` | 409 | No accepted offer on the deal | Accept an offer first. |
| `CONTRACT_DEAL_CLOSED` | 409 | The deal is won or lost (or not at CONTRACT when signing) | A lost deal's contract cannot be signed. |
| `CONTRACT_TYPE_MISMATCH` | 400 | `type` does not match the deal | SALE for a sale deal, RENTAL for a rent deal. |
| `CONTRACT_CURRENCY_MISMATCH` | 400 | The currency is not the deal's | `details[0].field` is `currency`. |
| `CONTRACT_END_DATE_REQUIRED` | 400 | A rental without an end date | `details[0].field` is `endDate`. |
| `CONTRACT_DATES_INVALID` | 400 | The end date is not after the start date | `details[0].field` is `endDate`. |
| `CONTRACT_NOT_DRAFT` | 409 | Editing or deleting a contract that was sent | Only drafts change; after SENT a contract is never deleted. |
| `CONTRACT_INVALID_STATUS_TRANSITION` | 409 | The status move is not allowed | SALE: DRAFT → SENT → SIGNED → COMPLETED. RENTAL: … SIGNED → TERMINATED; ACTIVE → COMPLETED / TERMINATED. ACTIVE and EXPIRED are set by the daily job. |
| `CONTRACT_DOCUMENT_REQUIRED` | 409 | Signing without the signed PDF | Upload the PDF first. |
| `CONTRACT_SIGNED_AT_INVALID` | 400 | No signing date, or one in the future | `details[0].field` is `signedAt`. |
| `CONTRACT_TERMINATION_REASON_REQUIRED` | 400 | Terminating without a reason | `details[0].field` is `terminationReason`. |
| `CONTRACT_DOCUMENT_LOCKED` | 409 | Replacing the PDF of a signed contract | The PDF can change only while DRAFT or SENT. |
| `CONTRACT_DOCUMENT_MISSING` | 404 | No PDF to download (or none sent) | Upload the signed PDF. |

## Clients (`apps/api/src/modules/clients/clients.errors.ts`)

Routes under `/api/clients` (docs/business/clients.md). Agents read and write their own clients; admins read all and get `AUTH_FORBIDDEN` on writes.

| Code | Status | Meaning | Likely cause / fix |
|---|---|---|---|
| `CLIENT_NOT_FOUND` | 404 | No client with this id that the user may see | Wrong id, deleted, or another agent's client (never revealed as 403). |
| `CLIENT_DUPLICATE` | 409 | A live client already has this email or phone | Emails match without regard to case; phones in E.164. Across all agents; the response never says whose. |
| `CLIENT_CONTACT_REQUIRED` | 400 | Neither email nor phone | `details` names `email` and `phone`. |
| `CLIENT_INVALID_STATUS_TRANSITION` | 409 | The status move is not allowed | LEAD → ACTIVE → CLOSED; LEAD/ACTIVE → LOST; LOST → LEAD. |
| `CLIENT_LOST_REASON_REQUIRED` | 400 | LOST without a reason | `details[0].field` is `lostReason`. |
| `CLIENT_HAS_HISTORY` | 409 | Delete refused | The client has viewings or deals; mark them lost instead. |
| `CLIENT_LEAD_SOURCE_INVALID` | 400 | Unknown or inactive lead source chosen | Inactive sources stay on existing clients but cannot be chosen again. |
| `CLIENT_LEAD_SOURCE_REQUIRED` | 400 | A client without a lead source | Every client has one (lead-sources.md §3); choose "Other" if unsure. `details[0].field` is `leadSourceId`. |
| `CLIENT_PREFERENCES_INVALID` | 400 | A preference range is upside down | `details` names each `max*` field below its `min*`. |

## Properties (`apps/api/src/modules/properties/properties.errors.ts`)

Routes under `/api/properties` (docs/business/properties.md). Agents write their own listings; they read their own plus other agents' `AVAILABLE` / `RESERVED` / `UNDER_OFFER` listings (without the owner). Admins read everything and get `AUTH_FORBIDDEN` on writes.

| Code | Status | Meaning | Likely cause / fix |
|---|---|---|---|
| `PROPERTY_NOT_FOUND` | 404 | No listing with this id that the user may read or write | Wrong id, deleted, another agent's draft/withdrawn listing, or a write to another agent's shared listing (never revealed as 403). |
| `PROPERTY_OWNER_INVALID` | 400 | `ownerId` is not one of the agent's live owners | Choose one of your own owners. `details[0].field` is `ownerId`. |
| `PROPERTY_READ_ONLY` | 409 | The listing is `SOLD` or `RENTED` | Closed listings can't change (Deals will own them). |
| `PROPERTY_INVALID_STATUS_TRANSITION` | 409 | The status move is not allowed | See the state machine in properties.md §3. `SOLD`/`RENTED` are never set by hand. |
| `PROPERTY_NOT_PUBLISHABLE` | 409 | Going `AVAILABLE` (or editing a live listing) without what it needs | `details` lists each missing item: `price`, `addressLine`, `district`, `photos` (at least one, with a cover). |
| `PROPERTY_CANNOT_DELETE` | 409 | Delete refused | Only drafts without viewings can be deleted; withdraw instead. |
| `PROPERTY_PHOTO_NOT_FOUND` | 404 | The photo is not on this listing | Stale page; reload. |
| `PROPERTY_PHOTO_LIMIT` | 409 | The listing already has 20 photos | Delete one first. The uploaded file is removed from storage by the worker. |
| `PROPERTY_PHOTO_REQUIRED` | 409 | Deleting the last photo of a listing that is not a draft | Add another photo first. |
| `PROPERTY_PHOTO_ORDER_INVALID` | 400 | A reorder did not list every photo exactly once | Stale page (a photo was added or removed meanwhile); reload. |

Photo uploads also return the `STORAGE_*` codes above. Signing and confirming uploads are rate-limited per IP (`UPLOAD_RATE_LIMIT_PER_MINUTE`, default 30).

## Commissions (`apps/api/src/modules/commissions/commissions.errors.ts`)

Routes under `/api/commissions` (docs/business/commissions.md). Admins read all and write (approve, pay, adjust, cancel); agents read their own only and get `AUTH_FORBIDDEN` (403) on writes. Bulk writes are all-or-nothing.

| Code | Status | Meaning | Likely cause / fix |
|---|---|---|---|
| `COMMISSION_NOT_FOUND` | 404 | No commission with this id that the user may see | Another agent's commission is never revealed. For a bulk action, `details` lists the unknown ids (`field: "ids"`). |
| `COMMISSION_INVALID_STATUS_TRANSITION` | 409 | The status move is not allowed | PENDING → APPROVED → PAID; PENDING/APPROVED → CANCELLED. In a bulk action nothing changes and `details` lists every refused commission (`field`: its id, `message`: its status). |
| `COMMISSION_NOT_ADJUSTABLE` | 409 | Adjusting a paid or cancelled commission | Only pending or approved amounts change. |
| `COMMISSION_PAID_AT_INVALID` | 400 | The payment date is in the future | `details[0].field` is `paidAt`. |
| `COMMISSION_CANCEL_NOTE_REQUIRED` | 400 | Cancelling with reason `OTHER` and no note | `details[0].field` is `note`. |
| `COMMISSION_INVALID_PERIOD` | 400 | A custom period without both dates, or upside down | Send `from` and `to` (YYYY-MM-DD). |

## Reassignment (`apps/api/src/modules/reassignment/reassignment.errors.ts`)

Routes under `/api/admin/reassignments` (docs/business/reassignment.md). Admins only; agents get `AUTH_FORBIDDEN` (403).

| Code | Status | Meaning | Likely cause / fix |
|---|---|---|---|
| `REASSIGN_INVALID_TARGET` | 400 | The target is not an active agent, is the source agent, or a selected record already belongs to it | `details` names each record (`field: "records"`). |
| `REASSIGN_RECORD_NOT_FOUND` | 404 | Some selected clients or owners do not exist (or were deleted) | `details` lists the ids (`field: "ids"`). |
| `REASSIGN_SOURCE_NOT_FOUND` | 404 | "Move all" without a valid source agent | `details[0].field` is `fromAgentId`. |
| `REASSIGN_NOTHING_TO_MOVE` | 400 | No clients or owners selected, or the source agent has none | Choose records, or another agent. |
| `REASSIGN_PREVIEW_STALE` | 409 | The records changed since the preview (the snapshot differs) | Preview again, then confirm. |
| `REASSIGN_CONFLICT_DECISION_REQUIRED` | 400 | A moved viewing overlaps the target calendar and has no KEEP/CANCEL decision | `details` lists the viewing ids (`field: "decisions"`). |
| `REASSIGN_JOB_RUNNING` | 409 | A queued or running job already moves this agent's work | Wait for it (see `GET /admin/reassignments/jobs/:id`). |
| `REASSIGN_JOB_NOT_FOUND` | 404 | No job with this id | Wrong id. |

## Lead sources (`apps/api/src/modules/lead-sources/lead-sources.errors.ts`)

Routes under `/api/lead-sources` (docs/business/lead-sources.md). Agents and admins read; only admins write (agents get `AUTH_FORBIDDEN`).

| Code | Status | Meaning | Likely cause / fix |
|---|---|---|---|
| `LEAD_SOURCE_NOT_FOUND` | 404 | No lead source with this id | Wrong id. |
| `LEAD_SOURCE_DUPLICATE` | 409 | Another source has this name (ignoring case) | `details[0].field` is `name`. Holds under races (unique index on `lower(name)`). |
| `LEAD_SOURCE_IN_USE` | 409 | Deleting a source that clients use | Deactivate it instead. |
| `LEAD_SOURCE_PROTECTED` | 409 | Renaming, deactivating or deleting "Other" | "Other" is always available. |
| `LEAD_SOURCE_ORDER_INVALID` | 400 | The new order does not list every source exactly once | Send all ids. |
| `LEAD_SOURCE_INVALID_PERIOD` | 400 | A custom period without both dates, or upside down | Send `from` and `to` (YYYY-MM-DD). |

## Agents (`apps/api/src/modules/agents/agents.errors.ts`)

Admin-only routes under `/api/admin/agents` (docs/business/admin.md §3). A non-admin gets `AUTH_FORBIDDEN`.

| Code | Status | Meaning | Likely cause / fix |
|---|---|---|---|
| `AGENT_NOT_FOUND` | 404 | No agent with this id | Wrong id, the agent was deleted, or the id belongs to a non-agent account (admins, clients and owners are never managed here). |
| `AGENT_EMAIL_TAKEN` | 409 | Another account uses this email | Emails are unique without regard to case. `details[0].field` is `email`. |
| `AGENT_LICENSE_TAKEN` | 409 | Another agent has this license number | `details[0].field` is `licenseNumber`. |
| `AGENT_HAS_HISTORY` | 409 | Delete refused | The agent has signed in or has related records (admin.md §5). Suspend instead. |
| `AGENT_ALREADY_SUSPENDED` | 409 | Suspend on a suspended agent | Usually a double click or a stale page; reload. |
| `AGENT_ALREADY_ACTIVE` | 409 | Reactivate on an active agent | Usually a double click or a stale page; reload. |

`AUTH_WEAK_PASSWORD` is also returned by create and reset when the admin types a temporary password that fails the policy (`details[0].field` is `temporaryPassword`).

## Admin dashboard (`apps/api/src/modules/admin-dashboard/admin-dashboard.errors.ts`)

| Code | Status | Meaning | Likely cause / fix |
|---|---|---|---|
| `DASHBOARD_INVALID_PERIOD` | 400 | Custom period rejected | `from`/`to` missing, `from` after `to`, an impossible date, or a range longer than 3 years. |

## Reports (`apps/api/src/modules/reports/reports.errors.ts`)

| Code | Status | Meaning | Likely cause / fix |
|---|---|---|---|
| `REPORT_INVALID_PERIOD` | 400 | Custom period rejected | `from`/`to` missing, `from` after `to`, or a range longer than 3 years. |
| `REPORT_SORT_INVALID` | 400 | `sort` is not one of the report table's sort keys | `details[0].message` lists the allowed keys. |

An agent asking for the agent performance report gets 403; an unknown report name gets 404.

## Exports (`apps/api/src/modules/exports/exports.errors.ts`)

| Code | Status | Meaning | Likely cause / fix |
|---|---|---|---|
| `EXPORT_INVALID_FILTERS` | 400 | A filter that does not belong to this export type (request time) | Audit filters only for `audit-log`; agent and deal type only for reports. `details` lists the fields. Also stored on a `FAILED` export (below). |
| `EXPORT_RATE_LIMITED` | 429 | The user requested 5 exports in the last hour | Wait, then try again (reports.md §4). |
| `EXPORT_NOT_FOUND` | 404 | No export with this id **for this user** | Someone else's export is "not found", never "forbidden". |
| `EXPORT_NOT_READY` | 409 | Download asked while the export is queued, building or failed | Wait for `READY` (the exports page refreshes on its own). |
| `EXPORT_EXPIRED` | 410 | The file was deleted after 7 days | Export the report again. |

Stored on a `FAILED` export (`error` column), never returned by a request:

| Code | Meaning |
|---|---|
| `EXPORT_TOO_LARGE` | More than 100,000 rows; narrow the filters. |
| `EXPORT_FORBIDDEN` | The job re-checked the user and they lost access (suspended, role changed, admin-only report). |
| `EXPORT_INVALID_FILTERS` | The stored filters no longer validate (e.g. the period is now invalid). |
| `EXPORT_FAILED` | Unexpected error (e.g. storage down) after the last retry. |

## Account (`apps/api/src/modules/account/account.errors.ts`)

| Code | Status | Meaning | Likely cause / fix |
|---|---|---|---|
| `ACCOUNT_NOT_FOUND` | 404 | The signed-in user no longer exists | Deleted while signed in; sign in again. |
| `ACCOUNT_PHONE_REQUIRED` | 400 | An agent tried to clear their phone | Agents keep a phone number (account.md §2). `details[0].field` is `phone`. |
| `ACCOUNT_SESSION_NOT_FOUND` | 404 | Signing out a session that is not yours or already ended | Reload the sessions list. |

The avatar uses the storage codes (`STORAGE_UPLOAD_NOT_FOUND`, `STORAGE_FILE_TYPE_NOT_ALLOWED`, `STORAGE_FILE_TOO_LARGE` with a 5 MB limit). Password change keeps `AUTH_CURRENT_PASSWORD_INVALID`, `AUTH_PASSWORD_UNCHANGED`, `AUTH_WEAK_PASSWORD`, and now also `AUTH_TOO_MANY_ATTEMPTS` after repeated wrong current passwords.

## Audit log (`apps/api/src/modules/audit-log/audit-log.errors.ts`)

| Code | Status | Meaning | Likely cause / fix |
|---|---|---|---|
| `AUDIT_LOG_INVALID_PERIOD` | 400 | Custom period without both dates, or upside down | Send `from` and `to` (YYYY-MM-DD), in order. |
| `AUDIT_LOG_CURSOR_INVALID` | 400 | The `after` cursor is not a row that exists | The row was removed by retention, or the id is wrong; reload from the first page. |

Agents get 403 on every audit log route.

## Agency settings (`apps/api/src/modules/settings/settings.errors.ts`)

| Code | Status | Meaning | Likely cause / fix |
|---|---|---|---|
| `SETTINGS_STALE` | 409 | The save was based on an older version | Another admin saved first; reload and make the change again (agency-settings.md §4). |

Field errors (name, rates, stuck days) are the usual `COMMON_VALIDATION_FAILED`; sending `currency` or `timeZone` is refused the same way (they stay in configuration).

## Notifications (`apps/api/src/modules/notifications/notifications.errors.ts`)

| Code | Status | Meaning | Likely cause / fix |
|---|---|---|---|
| `NOTIFICATION_NOT_FOUND` | 404 | No notification with this id **for this user** | Someone else's notifications are "not found". |
| `NOTIFICATION_CURSOR_INVALID` | 400 | The `after` cursor is not one of the user's notifications | It was removed by retention; reload from the first page. |

The live socket (`/api/socket.io`) answers no error codes: an unauthenticated, non-staff or foreign-origin connection is simply disconnected.

## Documents (`apps/api/src/modules/documents/documents.errors.ts`)

Routes under `/api/documents` (docs/business/documents.md). File checks answer the storage codes: `STORAGE_FILE_TYPE_NOT_ALLOWED` (not a PDF, JPG, PNG or WebP by its bytes) and `STORAGE_FILE_TOO_LARGE` (over 10 MB). A document the user may not see answers `DOCUMENT_NOT_FOUND`, never `AUTH_FORBIDDEN`; a visible document the user may not change answers `AUTH_FORBIDDEN`.

| Code | Status | Meaning | Likely cause / fix |
|---|---|---|---|
| `DOCUMENT_NOT_FOUND` | 404 | No live document with this id that the user may see | Deleted, or a sensitive file on another agent's record. |
| `DOCUMENT_RECORD_NOT_FOUND` | 404 | The client, owner, property or deal does not exist or is not readable | Wrong id, a deleted record, or another agent's record. |
| `DOCUMENT_FILE_MISSING` | 400 | The upload has no `file` field | Send the file as multipart field `file`. |
| `DOCUMENT_LIMIT_REACHED` | 409 | The record already has 50 documents | Delete one first (also on restore). |
| `DOCUMENT_RESTORE_NOT_ALLOWED` | 409 | Deleted over 30 days ago, its record was deleted, or it is a signed contract | Upload the file again. |

## Tasks (`apps/api/src/modules/tasks/tasks.errors.ts`)

Routes under `/api/tasks` (docs/business/tasks.md). Agents write their own tasks; admins only read a record's tasks (`GET /api/tasks?recordType=&recordId=`), and every other admin call answers `AUTH_FORBIDDEN`. A task that is not the agent's (assigned to or created by them) answers `TASK_NOT_FOUND`; deleting a task the agent did not create answers `AUTH_FORBIDDEN` (cancel it instead).

| Code | Status | Meaning | Likely cause / fix |
|---|---|---|---|
| `TASK_NOT_FOUND` | 404 | No task with this id that the user may change | Another agent's task, or it was deleted. |
| `TASK_RECORD_NOT_FOUND` | 404 | The linked client, owner, property or deal does not exist, was deleted, or is not readable | A record the agent can read but does not own answers `AUTH_FORBIDDEN` instead. |
| `TASK_INVALID_STATUS_TRANSITION` | 409 | The move is not in tasks.md §2 | E.g. done → cancelled: reopen it first. |

## Activities (`apps/api/src/modules/activities/activities.errors.ts`)

Routes under `/api/activities` (docs/business/activities.md). Agents see and log activities on records they own; admins read all and delete with a reason; every other admin write answers `AUTH_FORBIDDEN`. Changing someone else's activity answers `AUTH_FORBIDDEN`.

| Code | Status | Meaning | Likely cause / fix |
|---|---|---|---|
| `ACTIVITY_NOT_FOUND` | 404 | No activity with this id on a record the user can see | Its record was reassigned away or deleted. |
| `ACTIVITY_RECORD_NOT_FOUND` | 404 | The client, owner, property or deal does not exist, was deleted, or is not the agent's | Another agent's record, even a readable shared listing. |
| `ACTIVITY_EDIT_WINDOW_CLOSED` | 409 | Logged more than 24 hours ago | It is history now; an admin can delete it with a reason. |
| `ACTIVITY_IN_FUTURE` | 400 | "When it happened" is in the future | An activity records something that already happened; plan it as a task. |
| `ACTIVITY_BODY_REQUIRED` | 400 | A Note without text | Write the note. |
| `ACTIVITY_REASON_REQUIRED` | 400 | An admin delete without `reason` (3–500 characters) | Send `{ "reason": "…" }`. |

## Messages (`apps/api/src/modules/messages/messages.errors.ts`)

Routes under `/api/conversations` and `/api/messages` (docs/business/messages.md), for agents, clients and owners. Admins get `AUTH_FORBIDDEN` (conversations are private). A conversation the user may not open answers `CONVERSATION_NOT_FOUND`; deleting someone else's message answers `AUTH_FORBIDDEN`. Message length is checked like any field (`COMMON_VALIDATION_FAILED`, 1–2,000 characters).

| Code | Status | Meaning | Likely cause / fix |
|---|---|---|---|
| `CONVERSATION_NOT_FOUND` | 404 | No conversation the user may open | Reassigned away, unlinked, or the record was deleted. |
| `CONVERSATION_CLOSED` | 409 | The other side can no longer read it | No linked login, no agent, or a suspended or deleted account. History stays readable. |
| `CONVERSATION_NO_PORTAL_LOGIN` | 409 | The client or owner has no active portal login | Link one on their page first (Portal login). |
| `CONVERSATION_NO_AGENT` | 409 | A portal user has no assigned agent | An admin assigns one (reassignment). |
| `CONVERSATION_RECORD_NOT_FOUND` | 404 | The client or owner does not exist or is not the agent's | — |
| `MESSAGE_NOT_FOUND` | 404 | No such message in a conversation the user may open | — |
| `MESSAGE_DELETE_WINDOW_CLOSED` | 409 | Sent more than 15 minutes ago | Messages cannot be taken back after that. |
| `MESSAGE_CURSOR_INVALID` | 400 | `before` is not a message of this conversation | Reload the conversation. |

## Portal logins (`apps/api/src/modules/portal-links/portal-links.service.ts`)

Routes `/api/clients/:id/portal-login` and `/api/owners/:id/portal-login` (messages.md §2). The record's agent links; only an admin unlinks (`AUTH_FORBIDDEN` otherwise).

| Code | Status | Meaning | Likely cause / fix |
|---|---|---|---|
| `PORTAL_LINK_RECORD_NOT_FOUND` | 404 | The client or owner does not exist or is not the agent's | — |
| `PORTAL_LINK_NO_ACCOUNT` | 409 | No portal account with the record's email, of the right role, linked to no other record | The person signs up with that email first. |
| `PORTAL_LINK_ALREADY_LINKED` | 409 | A login is already linked | An admin unlinks it first. |
| `PORTAL_LINK_NOT_LINKED` | 409 | Nothing to unlink | — |

## Global search

`GET /api/search?q=` (docs/business/global-search.md), staff only. A query shorter than 2 or longer than 100 characters is `COMMON_VALIDATION_FAILED`. More than 60 searches a minute by one user answers `COMMON_TOO_MANY_REQUESTS` (429) with `Retry-After` in seconds.

## Client portal (`apps/api/src/modules/portal/portal.service.ts`)

Routes under `/api/public/listings` (no sign-in) and `/api/portal` (clients only; staff get `AUTH_FORBIDDEN`), docs/business/client-portal.md. Viewing requests and cancellations answer the viewing codes (`VIEWING_TIME_CONFLICT`, `VIEWING_IN_PAST`, `VIEWING_INVALID_STATUS_TRANSITION`, …) as for agents. Preferences answer the client codes (`CLIENT_PREFERENCES_INVALID`).

| Code | Status | Meaning | Likely cause / fix |
|---|---|---|---|
| `PORTAL_NO_CLIENT_RECORD` | 404 | The client account has no client record | Accounts made before client-portal.md: an agent links it (Portal login on the client page). |
| `PORTAL_LISTING_NOT_FOUND` | 404 | The listing is not public (not `AVAILABLE`, or deleted) | It was sold, rented or withdrawn. |
| `PORTAL_DEAL_NOT_FOUND` | 404 | No deal of this client with this id | Someone else's deal, or deleted. |
| `PORTAL_NO_CONTRACT_DOCUMENT` | 404 | The deal has no signed contract PDF yet | The agent uploads it once signed. |

Client documents (`/api/portal/documents`) answer the document and storage codes (`DOCUMENT_NOT_FOUND`, `DOCUMENT_LIMIT_REACHED`, `STORAGE_FILE_TYPE_NOT_ALLOWED`, `STORAGE_FILE_TOO_LARGE`); a type other than Identity, Financial or Other is `COMMON_VALIDATION_FAILED`.

## Owner portal (`apps/api/src/modules/owner-portal/owner-portal.service.ts`)

Routes under `/api/owner` (owners only; others get `AUTH_FORBIDDEN`), docs/business/owner-portal.md.

| Code | Status | Meaning | Likely cause / fix |
|---|---|---|---|
| `OWNER_PORTAL_NOT_LINKED` | 404 | The owner account is not linked to a live owner record | The agent links it (Portal login on the owner page). |
| `OWNER_PORTAL_PROPERTY_NOT_FOUND` | 404 | No live property of this owner with this id (also on upload) | Someone else's property, or deleted. |
| `OWNER_PORTAL_DEAL_NOT_FOUND` | 404 | No live deal on this owner's properties with this id | — |
| `OWNER_PORTAL_NO_CONTRACT_DOCUMENT` | 404 | The deal has no signed contract PDF yet | The agent uploads it once signed. |

Owner documents (`/api/owner/documents`) answer the same document and storage codes as client documents; a type other than Identity, Title deed, Floor plan, Financial or Other is `COMMON_VALIDATION_FAILED`.

## Personal data requests (`apps/api/src/modules/privacy/privacy.errors.ts`)

Portal routes under `/api/privacy` (clients and owners), admin routes under `/api/admin/privacy-requests` (admins only); others get `AUTH_FORBIDDEN`. docs/business/pdpa.md.

| Code | Status | Meaning | Likely cause / fix |
|---|---|---|---|
| `PRIVACY_NOT_LINKED` | 404 | The portal login is not linked to a client or owner record | The agent links it first. |
| `PRIVACY_REQUEST_NOT_FOUND` | 404 | No such request (or not this person's) | — |
| `PRIVACY_RECORD_NOT_FOUND` | 404 | The client or owner does not exist, is already erased, or both or neither id was sent | Send exactly one of `clientId`, `ownerId`. |
| `PRIVACY_REQUEST_ALREADY_PENDING` | 409 | A request of this kind is already open for this person | Wait for it (a copy takes about a minute) or handle it. |
| `PRIVACY_REQUEST_NOT_PENDING` | 409 | The request was already completed, refused or cancelled | Reload the request. |
| `PRIVACY_EMAIL_MISMATCH` | 400 | The typed email is not the account email | Type the account email to confirm. |
| `PRIVACY_NAME_MISMATCH` | 400 | The typed name is not the person's name | Type the name shown on the request. |
| `PRIVACY_ERASURE_BLOCKED` | 409 | An open deal, a signed or active contract, or a live listing still needs the data; `details` lists them | Close them first, or refuse with the reason. |
| `PRIVACY_NOT_AN_ERASURE` | 409 | Only erasure requests are approved or refused | — |
| `PRIVACY_FILE_NOT_READY` | 409 | The copy is still being built (or failed) | Try again in a minute; ask again if it failed. |
| `PRIVACY_FILE_EXPIRED` | 410 | The copy was deleted 7 days after it was ready | Ask for a new copy. |

## Assistant (`apps/api/src/modules/assistant/assistant.errors.ts`)

| Code | Status | Meaning | Likely cause / fix |
|---|---|---|---|
| `ASSISTANT_CONVERSATION_NOT_FOUND` | 404 | No such conversation for this agent | Wrong id, another agent's conversation, or deleted after 30 days (ai-assistant.md §6). |
| `ASSISTANT_TURN_IN_PROGRESS` | 409 | A message was sent while the assistant is still answering | Wait for `assistant:changed` (or `isAnswering: false`), then send. A turn stuck by a crashed worker frees itself after 2 minutes. Also when Confirm or Cancel is pressed during a turn. |
| `ASSISTANT_ACTION_NOT_FOUND` | 404 | No such change waiting for Confirm | The card was already confirmed or cancelled, expired after 5 minutes, or is another agent's (ai-assistant.md §4). Ask the assistant again. |
| `ASSISTANT_AUDIO_MISSING` | 400 | A voice upload with no clip in the `audio` field | A client bug: send one file as `audio` (multipart). |
| `ASSISTANT_AUDIO_TOO_LARGE` | 413 | The clip is over 5 MB | Recordings stop at 60 seconds in the panel; a longer upload came from elsewhere. |
| `ASSISTANT_AUDIO_UNSUPPORTED` | 415 | The clip is not webm, ogg, mp4 or wav (checked from its first bytes) | An unusual browser recording format. The agent types instead. |
| `ASSISTANT_VOICE_UNAVAILABLE` | 503 | The AI service or OpenAI failed the transcription, or took over 20 s | Check the AI service logs ("Provider call failed"). Typing still works. |

Over 10 messages a minute or 200 a day, sending answers `COMMON_TOO_MANY_REQUESTS` with `Retry-After` (ai-assistant.md §8).

Tool refusals are not HTTP errors: they go back to the model, and the panel shows them as a refused action. `UNKNOWN_TOOL`, `INVALID_ARGUMENTS`, `UNKNOWN_RECORD` (a record id no lookup returned in the conversation), `TOOL_FAILED` (logged as "Assistant tool failed"), or the owning module's own code (e.g. `VIEWING_TIME_CONFLICT`).

## AI service (`apps/ai/app/errors.py`)

Internal only: returned by `apps/ai` to the API, never to a browser. It also uses `COMMON_VALIDATION_FAILED`, `COMMON_UNAUTHORIZED`, `COMMON_NOT_FOUND`, `COMMON_PAYLOAD_TOO_LARGE` and `COMMON_INTERNAL_ERROR` as above.

| Code | Status | Meaning | Likely cause / fix |
|---|---|---|---|
| `AI_PROVIDER_TIMEOUT` | 504 | OpenAI did not answer in `OPENAI_TIMEOUT_SECONDS` | Provider slow or down. The turn fails; the agent tries again. |
| `AI_PROVIDER_ERROR` | 502 | OpenAI refused or failed the call | Rate limit, outage, bad key or model id, or a tool schema OpenAI rejects (strict mode). The `warn` log "Provider call failed" has the status. |
| `AI_INVALID_OUTPUT` | 502 | The model's answer was refused | Unknown tool, arguments not a JSON object, more than one call, or an empty reply. The `warn` log "Model output refused" has the reason. |
| `AI_UNSUPPORTED_AUDIO` | 415 | `POST /v1/transcriptions` got bytes that are not webm, ogg, mp4 or wav | The API checks the same before forwarding, so seeing this means the two checks differ. |
