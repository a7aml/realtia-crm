"use client";

import type { ReactNode } from "react";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { RequireRole } from "@/features/auth/components/require-role";
import { PortalFrame } from "./portal-frame";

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
        {/* The header's bell keeps the live connection (messages too). */}
        {() => <PortalFrame>{children}</PortalFrame>}
      </RequireRole>
    </Suspense>
  );
}
