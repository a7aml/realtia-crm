// Mirrors the API's auth contract (apps/api/src/modules/auth). Keep in sync
// until a shared types package exists.
export type UserRole = "ADMIN" | "AGENT" | "CLIENT" | "OWNER";

/** Roles anyone may sign up as. Agents and admins are never self-registered. */
export type SignUpRole = "CLIENT" | "OWNER";

export type SignInScope = "portal" | "admin";

export interface CurrentUser {
  id: string;
  email: string;
  role: UserRole;
  firstName: string;
  lastName: string;
}

export const ROLE_LABELS: Record<UserRole, string> = {
  ADMIN: "Admin",
  AGENT: "Agent",
  CLIENT: "Client",
  OWNER: "Owner",
};
