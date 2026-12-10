"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { AccountPage } from "@/features/account/components/account-page";
import { useAccount } from "@/features/account/hooks/use-account";
import { useCurrentUser } from "@/features/auth/hooks/use-current-user";
import { YourDataSection } from "@/features/privacy/components/your-data-section";
import { ApiError } from "@/lib/api-error";
import { PortalFrame } from "./portal-frame";

const STAFF_PROFILE = { AGENT: "/profile", ADMIN: "/admin/profile" } as const;

/**
 * /account for clients and owners (client-portal.md §2). Staff have their
 * own account page inside the app; signed-out visitors sign in first.
 */
export function PortalAccount() {
  const router = useRouter();
  const { data: user, error } = useCurrentUser();
  const signedOut = error instanceof ApiError && error.status === 401;
  const staffPath =
    user?.role === "AGENT" || user?.role === "ADMIN"
      ? STAFF_PROFILE[user.role]
      : null;

  // Shares the account page's query: the page waits for the profile, so
  // the sections below it don't jump down when it arrives.
  const account = useAccount(Boolean(user && !staffPath));
  const ready = user && !staffPath && (account.data || account.error);

  useEffect(() => {
    if (signedOut) router.replace("/sign-in?next=%2Faccount");
    else if (staffPath) router.replace(staffPath);
  }, [signedOut, staffPath, router]);

  return (
    <PortalFrame width="max-w-3xl">
      {ready ? (
        <div className="flex flex-col gap-6">
          <AccountPage />
          <YourDataSection />
        </div>
      ) : (
        <Skeleton className="h-64 w-full" aria-label="Loading account" />
      )}
    </PortalFrame>
  );
}
