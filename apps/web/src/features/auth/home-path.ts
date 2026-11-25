import type { UserRole } from "./types";

/** Where each role lands after signing in (unless a safe ?next= is given). */
const HOME_BY_ROLE: Record<UserRole, string> = {
  AGENT: "/dashboard",
  ADMIN: "/account",
  CLIENT: "/account",
  OWNER: "/account",
};

export function homePathFor(role: UserRole): string {
  return HOME_BY_ROLE[role];
}
