"use client";

import { Link2Off } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Suspense } from "react";
import { EmptyState, SectionError } from "@/components/data-states";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { RequireRole } from "@/features/auth/components/require-role";
import { PortalFrame } from "@/features/portal/components/portal-frame";
import { isNotLinked, useOwnerMe } from "../api";
import { OWNER_PATHS } from "../types";

const Loading = () => (
  <PortalFrame>
    <Skeleton className="h-64 w-full" aria-label="Loading" />
  </PortalFrame>
);

/** §1: until the agent links the account, only Account works. */
function LinkedOnly({ children }: { children: ReactNode }) {
  const me = useOwnerMe();
  if (isNotLinked(me.error)) {
    return (
      <EmptyState
        icon={Link2Off}
        title="Your account is not linked yet"
        description="Your agent links it to your owner record; then your properties, viewings, offers and documents show here. If you have not spoken to an agent yet, contact the agency."
        action={
          <Button
            variant="outline"
            render={<Link href={OWNER_PATHS.account} />}
          >
            Your account
          </Button>
        }
      />
    );
  }
  if (me.error) {
    return <SectionError error={me.error} onRetry={() => void me.refetch()} />;
  }
  if (!me.data)
    return <Skeleton className="h-64 w-full" aria-label="Loading" />;
  return children;
}

/** Owners only; everyone else goes to their own home. */
export function OwnerPortalShell({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<Loading />}>
      <RequireRole role="OWNER" fallback={<Loading />}>
        {/* The header's bell keeps the live connection (messages too). */}
        {() => (
          <PortalFrame>
            <LinkedOnly>{children}</LinkedOnly>
          </PortalFrame>
        )}
      </RequireRole>
    </Suspense>
  );
}
