"use client";

import { usePathname, useRouter } from "next/navigation";
import { type ReactNode, useEffect } from "react";
import { ApiError } from "@/lib/api-error";
import { useCurrentUser } from "../hooks/use-current-user";
import type { CurrentUser, UserRole } from "../types";

interface RequireRoleProps {
  role: UserRole;
  /** Shown while the session is checked (and while redirecting). */
  fallback: ReactNode;
  children: (user: CurrentUser) => ReactNode;
}

const OTHER_ROLES_HOME = "/account";

/**
 * Client-side gate for a section of the app. Signed-out visitors go to
 * sign-in (and come back after); other roles go to their account page.
 * The API enforces access on every request; this only routes people.
 */
export function RequireRole({ role, fallback, children }: RequireRoleProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { data: user, error } = useCurrentUser();
  const isSignedOut = error instanceof ApiError && error.status === 401;
  const hasWrongRole = user !== undefined && user.role !== role;

  useEffect(() => {
    if (isSignedOut) {
      router.replace(`/sign-in?next=${encodeURIComponent(pathname)}`);
    } else if (hasWrongRole) {
      router.replace(OTHER_ROLES_HOME);
    }
  }, [isSignedOut, hasWrongRole, pathname, router]);

  if (!user || hasWrongRole) {
    return fallback;
  }
  return children(user);
}
