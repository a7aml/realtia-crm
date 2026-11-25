# 0005. Authentication and sessions

- Status: accepted
- Date: 2026-11-25

## Context

Security rules §1, §2, §6 and §8 define how auth must work: short access tokens, rotating refresh tokens with reuse detection, httpOnly cookies, CSRF protection, generic errors, rate limits and lockout. Only clients and owners may sign up; admins have a hidden sign-in page.

## Decision

**Tokens and cookies**
- Access token: JWT, HS256 pinned, 15 minutes, payload `{ sub, role }` only. Cookie `realtia_at`, path `/api`.
- Refresh token: 256-bit random value, 7 days, stored as an HMAC (`REFRESH_TOKEN_SECRET`), never in plain text. Cookie `realtia_rt`, path `/api/auth` (only sent to refresh and sign-out).
- Rotated on every refresh. Each sign-in starts a token family. Using a token that was already rotated revokes every session of that user. A token revoked by sign-out is just "expired" (no mass revocation).
- All auth cookies: `HttpOnly`, `SameSite=Strict`, `Secure` outside local http. The user is reloaded on every request, so suspending an account takes effect at once.

**CSRF**: double-submit. `GET /api/auth/csrf` sets a readable `realtia_csrf` cookie; every non-GET request must send it back in `X-CSRF-Token`. This also covers sign-in (login CSRF) and sign-out.

**One site for the browser**: the web app forwards `/api/*` to the API (Next.js rewrite). Cookies are first-party; without this they would not be sent once web (Vercel) and API (Railway) are on different sites.

**Enumeration**: same error for unknown email, wrong password and wrong sign-in page; a dummy argon2 check keeps timing equal; sign-up and "resend link" answer the same whether or not the email exists (an existing owner gets a notice email instead).

**Email verification**: required before sign-in. Single-use link, 24 h, token in the URL fragment (`#token=`) so it never reaches server logs or `Referer`. Mail goes through a `MailSender` adapter; the development adapter logs the link, and the API refuses to start in production until a real provider adapter exists.

**Abuse limits**: per-email lockout (5 failures → 15 min) in Redis, counted for unknown emails too. Per-IP limits (100/min, 10/min on auth routes) through our own Redis storage for `@nestjs/throttler` (the community package does not support NestJS 12).

**Roles**: sign-up accepts `CLIENT` and `OWNER` only. Agents are created by an admin (not built yet). Admins are created with `npm run admin:create` and sign in at `/admin/sign-in` (unlinked, `noindex`); the admin endpoint accepts only admins and the normal one rejects them.

**Logging**: Prisma error messages contain the full query arguments (including user input such as passwords), so the global filter logs only their type, operation, reason and code.

## Production requirement: client IP for rate limits

Next.js rewrites forward a client's `X-Forwarded-For` unchanged and do not add the client IP. Trusting it would let anyone fake their IP and dodge per-IP limits, so `TRUST_PROXY=0` until deployment is set up. Before going live:
1. Use a host that overwrites `X-Forwarded-For` with the real client IP at its edge (Vercel does).
2. Set `TRUST_PROXY` on the API to the exact number of proxies after that edge (e.g. Vercel → Railway edge = 2).
3. Make the API reachable only through the web app (private networking, or a shared secret header checked by a guard), otherwise a direct caller can forge the header.
4. Verify with a request carrying a fake `X-Forwarded-For`: the recorded IP must be the real one.

## Consequences

- Google sign-in (later) needs `User.passwordHash` to become optional (one migration) and an OAuth flow that issues the same session cookies.
- Password reset is not built yet; it should reuse the verification-token table (`PASSWORD_RESET`) and revoke all sessions on success.
