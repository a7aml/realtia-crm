"use client";

import { usePathname, useRouter } from "next/navigation";
import { type ReactNode, useEffect } from "react";
import { ApiError } from "@/lib/api-error";
import { CHANGE_PASSWORD_PATH, homePathFor } from "../home-path";
import { useCurrentUser } from "../hooks/use-current-user";
import type { CurrentUser, UserRole } from "../types";

interface RequireRoleProps {
  role: UserRole;
  /** Shown while the session is checked (and while redirecting). */
  fallback: ReactNode;
  children: (user: CurrentUser) => ReactNode;
}

/**
 * Client-side gate for a section of the app. Signed-out visitors go to
 * sign-in (and come back after); other roles go to their own home (the
 * same page sign-in sends them to); a user with a temporary password
 * changes it first.
 * The API enforces access on every request; this only routes people.
 */
export function RequireRole({ role, fallback, children }: RequireRoleProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { data: user, error } = useCurrentUser();
  const isSignedOut = error instanceof ApiError && error.status === 401;
  const hasWrongRole = user !== undefined && user.role !== role;
  // Signed in as another role: their own home, as after sign-in.
  const ownHome = hasWrongRole ? homePathFor(user.role) : null;
  const mustChangePassword = user?.mustChangePassword === true;

  useEffect(() => {
    if (isSignedOut) {
      router.replace(`/sign-in?next=${encodeURIComponent(pathname)}`);
    } else if (ownHome) {
      router.replace(ownHome);
    } else if (mustChangePassword) {
      router.replace(
        `${CHANGE_PASSWORD_PATH}?next=${encodeURIComponent(pathname)}`,
      );
    }
  }, [isSignedOut, ownHome, mustChangePassword, pathname, router]);

  if (!user || hasWrongRole || mustChangePassword) {
    return fallback;
  }
  return children(user);
}
