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
