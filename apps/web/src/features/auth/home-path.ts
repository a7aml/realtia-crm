import { safeRedirectPath } from "@/lib/safe-redirect";
import type { CurrentUser, UserRole } from "./types";

export const CHANGE_PASSWORD_PATH = "/change-password";

/** Where each role lands after signing in (unless a safe ?next= is given). */
const HOME_BY_ROLE: Record<UserRole, string> = {
  AGENT: "/dashboard",
  ADMIN: "/admin/dashboard",
  CLIENT: "/account",
  OWNER: "/account",
};

export function homePathFor(role: UserRole): string {
  return HOME_BY_ROLE[role];
}

/** Where a user goes right after signing in: the password change comes first. */
export function landingPathFor(user: CurrentUser, next: string | null): string {
  const destination = next
    ? safeRedirectPath(next, homePathFor(user.role))
    : homePathFor(user.role);
  return user.mustChangePassword
    ? `${CHANGE_PASSWORD_PATH}?next=${encodeURIComponent(destination)}`
    : destination;
}
