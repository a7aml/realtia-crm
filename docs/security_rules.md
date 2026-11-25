# Security Rules & Best Practices

Security is a requirement, not a feature. Every piece of code in this repo must follow these rules.
The system stores personal data, financial data and contracts, and serves several user roles with different access levels. Treat every request as potentially hostile.

**Code that breaks a rule here is not done, even if it works.**

---

## 0. Golden Rules

1. **Never trust the client.** Every input is validated and every action is authorized on the backend.
2. **Deny by default.** Every endpoint requires authentication unless explicitly marked public.
3. **Least privilege.** Users, services and database accounts get only the access they need.
4. **Check ownership, not just role.** Being logged in with the right role does not mean you can access *this* record.
5. **No secrets in code, logs, URLs or the frontend.**
6. **Fail securely.** On error, deny access and return a generic message.

---

## 1. Authentication

### Passwords
- Hash with **argon2id** (preferred) or **bcrypt** (cost ≥ 12). Never store plain or reversibly encrypted passwords.
- Minimum length 8 (recommend 12+). Check against common/breached passwords.
- Never return the password hash in any response. Exclude it with Prisma `select` / response DTOs.

### Tokens (JWT)
- **Access token:** short-lived (≈ 15 min).
- **Refresh token:** longer-lived (≈ 7 days), **rotated on every use**, stored **hashed** in the database so it can be revoked.
- Detect refresh token reuse: if an old token is reused, revoke all sessions for that user.
- Store tokens in **`httpOnly`, `Secure`, `SameSite=Strict` (or `Lax`) cookies**. Never in `localStorage`.
- Strong JWT secret (≥ 32 random bytes) from env. Separate secrets for access and refresh tokens.
- Always verify signature, expiry and algorithm. Explicitly set the allowed algorithm (no `none`).
- JWT payload holds only `userId` and `role`. No personal or sensitive data.
- On logout, password change or role change: revoke refresh tokens.

### Login & account flows
- **Generic errors:** "Invalid email or password." Never reveal whether an email exists (also on signup and password reset: "If this email exists, we sent a link").
- **Rate limit** login, signup, password reset and verification endpoints (see §8).
- **Account lockout / backoff** after repeated failed logins.
- **Password reset tokens:** random, single-use, stored hashed, expire in ≤ 30 min.
- **Email verification** required before sensitive actions.
- Self-signup can **never** create privileged roles. Privileged accounts are created only by an admin. The role is never accepted from the request body on signup.

---

## 2. Authorization (Most Important)

Broken access control is the #1 risk for this system, because different roles share the same data.

### Role-based access (RBAC)
- Use `JwtAuthGuard` + `RolesGuard` + `@Roles()` decorator on every protected route.
- Apply guards **globally**; mark public routes explicitly with a `@Public()` decorator.
- Never check roles manually inside controllers.

### Ownership / record-level access (prevents IDOR / BOLA)
- For **every** read, update and delete, check that the current user is allowed to access **that specific record**.
- Scope queries by the user: `where: { id, ownerId: currentUser.id }`. Do not fetch by `id` alone and then check.
- Centralize access rules in a policy layer (e.g. `<feature>.policy.ts` or a CASL ability). Do not scatter checks.
- If a user requests a record they cannot access, return **404**, not 403, to avoid revealing that it exists.
- Lists must be filtered by what the user may see. Never return all records and filter on the frontend.

### Mass assignment
- Never pass the request body directly to Prisma (`data: body`).
- DTOs whitelist allowed fields. Fields like `role`, `id`, `ownerId`, `userId`, `status`, `createdAt`, price/amount fields set by the system are **never** accepted from the client unless the role is explicitly allowed to change them.
- Ownership fields (`createdById`, `agentId`, etc.) are set from the authenticated user on the server.

### Business logic abuse
- Status changes go through the state machine with allowed transitions. A client cannot jump a record to any status.
- Validate that related records belong together (e.g. the referenced items exist and the user can access each of them).
- Prevent duplicate/replayed actions on critical operations (idempotency, unique constraints).

---

## 3. Injection

### SQL injection
- Use Prisma query methods. They are parameterized.
- Raw SQL only via the **tagged template** `prisma.$queryRaw\`...\``, which parameterizes values.
- **Never** use `$queryRawUnsafe` or `$executeRawUnsafe` with user input. Never build SQL with string concatenation.
- Dynamic sort/filter fields: map from an **allowlist** of permitted column names. Never pass user strings as column names.

### Other injection
- No `eval`, `new Function`, or dynamic `require` with user input.
- No shell commands built from user input. If unavoidable, use `execFile` with argument arrays, never `exec`.
- Validate regexes for ReDoS; never build a regex from user input without escaping.
- Guard against prototype pollution: never deep-merge untrusted objects into existing objects; `whitelist` DTOs strip unknown keys like `__proto__`.

---

## 4. Input Validation

- Global `ValidationPipe` with `whitelist: true`, `forbidNonWhitelisted: true`, `transform: true`.
- Every DTO field has type, format and length limits (`@IsString() @MaxLength(...)`, `@IsEmail()`, `@IsUUID()`, `@Min/@Max`).
- Validate numbers (no negative prices, sane ranges), dates (start before end), enums.
- Limit array sizes and request body size (e.g. 1 MB for JSON).
- Validate route params (`ParseUUIDPipe`).
- Frontend validation (zod) is for UX only. The backend always re-validates.

---

## 5. XSS (Cross-Site Scripting)

- React escapes output by default. Keep it that way.
- **Never** use `dangerouslySetInnerHTML`. If rich text is truly needed, sanitize with **DOMPurify** on render and on the server before storing.
- Never put user input in `href`, `src` or `style` without validating the URL scheme (`http:`/`https:` only, no `javascript:`).
- Set a strict **Content Security Policy** (see §9).
- Escape user content in emails and generated PDFs/documents.

---

## 6. CSRF & CORS

- Cookie-based auth needs CSRF protection: `SameSite=Strict/Lax` cookies **plus** a CSRF token (double-submit) for state-changing requests, or require a custom header the browser can't send cross-site.
- GET requests never change data.
- **CORS:** allow only the known frontend origin(s) from env. Never `origin: '*'` with credentials. Restrict methods and headers.

---

## 7. File Uploads

- Allowlist file types (e.g. images: jpg/png/webp; documents: pdf). Check the **real type from file content (magic bytes)**, not just the extension or `Content-Type`.
- Enforce max file size and max number of files per request.
- Rename files to random IDs. Never use the original filename as a path.
- Store files in cloud storage (Cloudinary/S3), never on the API server or in the web root.
- **Sensitive documents (contracts, IDs) are private.** Serve them only through short-lived **signed URLs** after an authorization check. Never public URLs.
- Public images (e.g. listing photos) may be public, but strip **EXIF metadata** (it may contain GPS location).
- Prefer direct uploads with signed upload URLs so files don't pass through the API.
- Never execute, unzip or render uploaded files on the server without sandboxing. Consider malware scanning for documents.
- Re-encode images when possible to remove hidden payloads.

---

## 8. Rate Limiting & DoS Protection

- Use `@nestjs/throttler` globally, with stricter limits on auth endpoints, password reset, signup, uploads and messaging.
- All list endpoints are paginated with a **max page size** (e.g. 100).
- Limit request body size, query complexity and include/join depth.
- Timeouts on outgoing HTTP requests.
- Behind a proxy (Render/Railway/Vercel), configure `trust proxy` correctly so rate limiting uses the real client IP.

---

## 9. HTTP Security Headers & Transport

- Use **helmet** in NestJS.
- Configure headers in Next.js (`next.config` headers):
  - `Content-Security-Policy` (strict; no `unsafe-inline`/`unsafe-eval` where possible)
  - `Strict-Transport-Security: max-age=31536000; includeSubDomains`
  - `X-Content-Type-Options: nosniff`
  - `X-Frame-Options: DENY` / CSP `frame-ancestors 'none'` (clickjacking)
  - `Referrer-Policy: strict-origin-when-cross-origin`
  - `Permissions-Policy` to disable unused features
- **HTTPS only** in production. Database connections use SSL (`sslmode=require`).
- Remove `X-Powered-By`.
- No open redirects: redirect targets must be relative paths or from an allowlist.

---

## 10. Realtime (Socket.io)

- Authenticate the socket **at handshake** using the same JWT/cookie. Reject unauthenticated connections.
- Authorize every room **join** and every **event**: a user can only join conversations they belong to.
- Validate every incoming event payload like a DTO.
- Rate limit messages per socket/user.
- Never broadcast to all; emit only to authorized rooms.
- Re-check authorization if a user's access changes (disconnect revoked users).
- Restrict socket CORS origins.

---

## 11. Secrets & Configuration

- All secrets come from environment variables, validated at startup.
- `.env` files are git-ignored. `.env.example` contains only fake values.
- **Frontend:** only variables prefixed `NEXT_PUBLIC_` reach the browser. Never put secrets in `NEXT_PUBLIC_` variables. Never import server-only code/secrets into client components (use the `server-only` package).
- Different secrets for development and production.
- Rotate any secret that is ever committed or leaked, immediately. Removing it from git is not enough.
- Enable GitHub **secret scanning** and push protection.

---

## 12. Sensitive Data & Privacy

- The system holds personal data (names, phones, emails, IDs, financial info, contracts). Follow data protection law where you operate (e.g. Singapore **PDPA**, GDPR if applicable).
- Collect only data that is needed. Mark sensitive fields clearly in the schema.
- Response DTOs return only fields the requesting role may see. Never return full Prisma models.
- Never log passwords, tokens, full IDs, card numbers or document contents.
- Encrypt highly sensitive fields at rest (e.g. ID numbers) with app-level encryption; keys come from env.
- Use **UUIDs** (or cuid) for public IDs, not sequential integers, to prevent enumeration.
- Support data deletion/export requests.

---

## 13. Errors & Logging

- Global exception filter returns a consistent, generic error. **No stack traces, SQL, file paths or library errors** in responses in production.
- Log security events: logins (success/fail), lockouts, permission denials, password/role changes, token reuse, file access to private documents.
- **Audit log** for sensitive actions (who, what, when, from where) on important records. Audit logs are append-only.
- Use structured logging (NestJS `Logger` / pino). Redact sensitive fields automatically.

---

## 14. Database Security

- The app connects with a database user that has only the privileges it needs (no superuser in production).
- Migrations run with a separate, more privileged connection (`DIRECT_URL`), only during deployment.
- SSL required for production connections.
- Enforce integrity in the database too: foreign keys, unique constraints, `NOT NULL`, check constraints.
- Use transactions for multi-step writes to avoid inconsistent states.
- Backups enabled and restore tested (Neon branching / point-in-time restore).
- The local Docker database is never exposed publicly; bind to `127.0.0.1`.

---

## 15. Dependencies & Supply Chain

- Commit lock files. Use `npm ci` / `pnpm install --frozen-lockfile` in CI.
- Enable **Dependabot** (or Renovate) and fix high/critical vulnerabilities promptly.
- Run `npm audit` (or `pnpm audit`) in CI.
- Add only well-maintained, widely used packages. Ask before adding a new dependency.
- Enable GitHub **CodeQL** code scanning.

---

## 16. Docker & Deployment

- Use official, pinned image versions (no `latest`).
- Run containers as a non-root user.
- Multi-stage builds; production images contain no dev dependencies, source maps or secrets.
- Never bake `.env` into images. Add a `.dockerignore`.
- Disable debug mode, Swagger UI (or protect it with auth), and verbose errors in production.

---

## 17. Future AI Service (when added)

- The FastAPI service is **internal only**: not publicly exposed, or protected by a service-to-service secret/token and network rules.
- NestJS performs authorization **before** sending data to the AI service. The AI service never decides access.
- Send only the minimum data the AI needs, scoped to what the requesting user may see.
- Treat all AI output as **untrusted input**: validate, sanitize and never execute it or use it directly in queries.
- Defend against **prompt injection**: user content (messages, notes, documents) is data, never instructions. AI cannot trigger privileged actions without normal authorization checks.
- No SSRF: the AI service must not fetch arbitrary user-supplied URLs.
- Rate limit and cost-limit AI endpoints.

---

## 18. Security Testing

- Write tests for authorization: for each protected endpoint, test that other roles and other users **cannot** access or modify the record.
- Test auth flows: expired token, tampered token, reused refresh token, locked account.
- Test validation: oversized input, wrong types, extra fields, malicious strings.
- Run dependency and code scanning in CI.

---

## 19. Security Checklist (every task)

- [ ] Endpoint is protected by default; public only if explicitly intended.
- [ ] Role check **and** ownership/record-level check are in place.
- [ ] Queries are scoped to the current user where needed.
- [ ] DTO validates and whitelists every input; no mass assignment.
- [ ] No raw unsafe SQL; dynamic fields use an allowlist.
- [ ] Response returns only allowed fields; no sensitive data leaked.
- [ ] No secrets in code, logs, URLs or client bundles.
- [ ] Errors are generic to the client and logged safely on the server.
- [ ] Rate limiting applied where relevant.
- [ ] File uploads validated by content, size-limited, stored privately when sensitive.
- [ ] Socket events authenticated and authorized.
- [ ] Authorization tests written for the new endpoints.