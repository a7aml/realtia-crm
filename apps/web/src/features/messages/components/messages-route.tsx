"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { AgentShell } from "@/components/layout/app-shell";
import { Skeleton } from "@/components/ui/skeleton";
import { homePathFor } from "@/features/auth/home-path";
import { useCurrentUser } from "@/features/auth/hooks/use-current-user";
import { useNotificationsLive } from "@/features/notifications/hooks/use-notifications";
import { ApiError } from "@/lib/api-error";
import { MessagesView } from "./messages-view";
import { PortalFrame } from "@/features/portal/components/portal-frame";

/**
 * Owners keep a live connection here; staff and clients get it from the
 * bell in their header.
 */
function PortalMessages({ isOwner }: { isOwner: boolean }) {
  useNotificationsLive(isOwner);
  return (
    <PortalFrame>
      <MessagesView mode="portal" />
    </PortalFrame>
  );
}

/**
 * `/messages` serves agents (inside their app) and clients and owners
 * (in the portal). Admins have no messages (decisions) and go home.
 */
export function MessagesRoute() {
  const router = useRouter();
  const { data: user, error } = useCurrentUser();
  const isSignedOut = error instanceof ApiError && error.status === 401;
  const isAdmin = user?.role === "ADMIN";

  useEffect(() => {
    if (isSignedOut) router.replace("/sign-in?next=%2Fmessages");
    else if (isAdmin) router.replace(homePathFor("ADMIN"));
  }, [isSignedOut, isAdmin, router]);

  if (user?.role === "AGENT") {
    return (
      <AgentShell>
        <MessagesView mode="agent" />
      </AgentShell>
    );
  }
  if (user?.role === "CLIENT" || user?.role === "OWNER") {
    return <PortalMessages isOwner={user.role === "OWNER"} />;
  }
  return (
    <div className="p-8" aria-busy="true" aria-label="Loading">
      <Skeleton className="h-8 w-48" />
    </div>
  );
}
