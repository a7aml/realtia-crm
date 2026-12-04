# 0006. No email verification at sign-up

- Status: accepted (decided by the project owner)
- Date: 2026-11-25
- Amends: [0005](0005-authentication.md)

## Context

The first version required confirming the email (a link sent by email) before signing in. The owner decided that an account created with email and password should work immediately. Google sign-in, added later, provides a verified email from Google.

Without a confirmation email, sign-up cannot keep the rule "never reveal whether an email exists" (security rules §1): it must either say that the email is taken or silently fail, and a silent failure is revealed anyway by the next sign-in attempt.

## Decision

- `POST /api/auth/sign-up` creates the account and signs it in at once (sets the session cookies, `201` with the user).
- A registered email gets `409 AUTH_EMAIL_TAKEN` ("An account with this email already exists"). **This is an accepted exception to security rules §1**, approved by the owner. Rate limits (10 auth requests per minute per IP) slow down bulk checking.
- Accounts are stored with `emailVerifiedAt = null`. If sensitive actions are defined later, they can still require a verified email.
- Removed: verification links, the `/verify-email` page and endpoints, the "someone tried to sign up" notice and the mail module. No email provider is needed to run in production now.
- Sign-in and everything else is unchanged (generic errors, lockout, rotation, CSRF).

## Consequences

- Anyone can create an account with an email address they do not own. That account cannot reach anything sensitive today; when sensitive actions are defined, decide whether they require a verified email.
- **Rule for Google sign-in (later):** never link a Google identity automatically to an existing account whose email is unverified. Otherwise someone could create a password account with another person's email first, and keep access through that password after the real owner signs in with Google ("account pre-hijacking"). Options when building it: refuse and ask the user to sign in with the password first, or take over the account only after revoking its sessions and removing the unverified password.
- No email provider is needed: password reset by email was dropped by the owner (2026-12-04).
