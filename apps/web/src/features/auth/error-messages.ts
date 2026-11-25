import { ApiError, CLIENT_ERROR_CODES } from "@/lib/api-error";

/**
 * API error code → message shown to people. The UI never shows the API's
 * own message text (maintainability rules §3).
 */
const MESSAGES: Record<string, string> = {
  AUTH_INVALID_CREDENTIALS: "Invalid email or password.",
  AUTH_EMAIL_NOT_VERIFIED: "Confirm your email address before signing in.",
  AUTH_ACCOUNT_DISABLED: "This account can't sign in. Contact support.",
  AUTH_TOO_MANY_ATTEMPTS:
    "Too many failed attempts for this email. Try again later.",
  AUTH_WEAK_PASSWORD: "Choose a stronger password.",
  AUTH_CSRF_INVALID:
    "Your session needs a refresh. Reload the page and try again.",
  AUTH_VERIFICATION_LINK_INVALID:
    "This link is invalid or has expired. Request a new one below.",
  AUTH_SESSION_EXPIRED: "Your session has ended. Sign in again.",
  AUTH_SESSION_REVOKED:
    "For your security, you were signed out on all devices. Sign in again.",
  COMMON_TOO_MANY_REQUESTS: "Too many requests. Wait a minute and try again.",
  COMMON_VALIDATION_FAILED: "Check the highlighted fields.",
  [CLIENT_ERROR_CODES.network]:
    "Can't reach Realtia. Check your connection and try again.",
};

const FALLBACK_MESSAGE = "Something went wrong. Try again.";

export interface ErrorDescription {
  message: string;
  /** Shown for unexpected errors, so support can find the request in the logs. */
  requestId?: string;
}

export function describeError(error: unknown): ErrorDescription {
  if (!(error instanceof ApiError)) {
    return { message: FALLBACK_MESSAGE };
  }
  const known = MESSAGES[error.code];
  return known
    ? { message: known }
    : { message: FALLBACK_MESSAGE, requestId: error.requestId };
}

export function hasErrorCode(error: unknown, code: string): boolean {
  return error instanceof ApiError && error.code === code;
}
