const DEFAULT_AFTER_SIGN_IN = "/account";

/**
 * Where to go after sign-in, taken from `?next=`. Only a path on this site is
 * accepted: never another origin (open redirect, security rules §9).
 * Rejects "//evil.com", "/\\evil.com", "https://..." and anything odd.
 */
export function safeRedirectPath(
  next: string | null | undefined,
  fallback = DEFAULT_AFTER_SIGN_IN,
): string {
  if (!next || !next.startsWith("/") || next.startsWith("//")) {
    return fallback;
  }
  if (/[\\\s]/.test(next) || next.startsWith("/api")) {
    return fallback;
  }
  const url = new URL(next, "http://placeholder.invalid");
  return url.origin === "http://placeholder.invalid"
    ? `${url.pathname}${url.search}${url.hash}`
    : fallback;
}
