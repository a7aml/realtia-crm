"use client";

import type { ReactNode } from "react";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { RequireRole } from "@/features/auth/components/require-role";
import { useNotificationsLive } from "@/features/notifications/hooks/use-notifications";
import { PortalFrame } from "./portal-frame";

/** Keeps the live connection open (messages badge, messages.md §4). */
function Live({ children }: { children: ReactNode }) {
  useNotificationsLive(true);
  return children;
}

const Loading = () => (
  <PortalFrame>
    <Skeleton className="h-64 w-full" aria-label="Loading" />
  </PortalFrame>
);

/** Clients only; everyone else goes to their own home. */
export function ClientPortalShell({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<Loading />}>
      <RequireRole role="CLIENT" fallback={<Loading />}>
        {() => (
          <Live>
            <PortalFrame>{children}</PortalFrame>
          </Live>
        )}
      </RequireRole>
    </Suspense>
  );
}
