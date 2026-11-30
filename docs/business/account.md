# Business Rules: Account (Admin and Agent)

Source of truth for a signed-in staff member's own account. Defined by the project owner (Ahmed). Code that disagrees with this file is wrong; change this file first, then the code.

Status: rules approved by the owner (2026-11-30). Open questions answered with the proposed defaults (2026-11-30).

---

## 1. Scope

- Pages: `/profile` (agent) and `/admin/profile` (admin), titled "Your account" and opened from the user menu in the top bar. (`/account` is already the portal users' page.)
- The client and owner portal account page (`/account` for portal users) is **out of scope**; it is handled with the portal modules.
- A user only ever sees and changes **their own** account. Changing other users is the Agents module (admin.md §3).

## 2. Profile

- **Shown:** first name, last name, email, phone, role, avatar, member since, last sign-in.
- **Agents also see (read only):** license number, sale and rental commission rates. Only an admin changes these (admin.md §3).
- **Editable by the user:** first name, last name (1–100 characters each), phone (same format as on the agent form), avatar. An agent cannot clear their phone (admins require one on the agent form); an admin may (`ACCOUNT_PHONE_REQUIRED`).
- **Not editable by the user:** email, role, status. An admin's own email cannot change until an email-change flow exists (ADR 0006: no email verification).
- **Avatar:** one image, jpg/png/webp, max 5 MB, uploaded directly to storage like property photos (storage.md), shown cropped square. Removing it falls back to initials. The old image is deleted by the media queue.
- Every change writes an `AuditLog` row (`account.updated`, before/after of changed fields).

## 3. Password

- **Change password:** current password + new password + confirmation. The new password follows the existing policy (security rules §1) and must differ from the current one.
- On success: every **other** session of the user is signed out (refresh tokens revoked); the current session stays signed in. `AuditLog` row `account.password_changed` (no password data).
- Wrong current password: `AUTH_CURRENT_PASSWORD_INVALID` (the existing code); counted toward the sign-in lockout (security rules §1). Once locked, both sign-in and password change answer `AUTH_TOO_MANY_ATTEMPTS`.
- Rate limited like sign-in.
- The forced first-time change (`mustChangePassword`) keeps working as today.

## 4. Sessions

- A list of the user's active sessions: device (from the browser's user agent, e.g. "Edge on Windows"), approximate IP, signed in at, last used. The current one is marked.
- **Sign out a session**, and **Sign out of all other sessions**. `AuditLog` row `account.sessions_revoked`.

## 5. Not in this module

- Notification preferences: none (notifications.md, answered question 1).
- Deleting one's own account: not allowed (an admin suspends or deletes agents; admin.md §3).

## Decisions

- Same page layout for admins and agents; agent-only fields are hidden for admins.
- "Last used" of a session is the time its refresh token was last rotated.
- The current password is required for a password change even right after sign-in.

## Answered questions

1. Agents **can** change their own phone number.
2. An admin's own email **stays fixed** for now (no email-change flow).
