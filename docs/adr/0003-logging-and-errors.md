# 0003. Logging, request IDs and error responses

- Status: accepted
- Date: 2026-11-24

## Decision

- **Logger:** `nestjs-pino`. JSON to stdout in test/production, pretty in development. Level from `LOG_LEVEL`. Every line carries `service`, `env`, `version` (`APP_VERSION`), and `req.id` for request-scoped logs.
- **Redaction:** authorization/cookie headers and `password`, `token`, `accessToken`, `refreshToken`, `passwordHash` fields.
- **Request ID:** taken from an incoming `X-Request-Id` if it is short and plain (`[A-Za-z0-9._-]{1,128}`), otherwise a UUID. Echoed in the response header and in every error body.
- **Request log level:** 5xx → `error`, 4xx → `warn`, else `info`. `/health/live` is not logged.
- **Errors:** one global `AllExceptionsFilter`; shape and codes in `docs/errors.md`. It logs only 5xx (with stack), since 4xx are already in the request log: each error is logged once.

## Not yet

Sentry (needs an account/DSN) and the user ID in log context.

Done since: queue job correlation. Every job carries the request's id (`JobMeta.correlationId`, `src/queues/queue.constants.ts`), so worker logs match the request that queued them.
