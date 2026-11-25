"use client";

import { Loader2, LogOut, RotateCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiError } from "@/lib/api-error";
import { describeError } from "../error-messages";
import { useCurrentUser } from "../hooks/use-current-user";
import { useSignOut } from "../hooks/use-sign-out";
import { ROLE_LABELS } from "../types";
import { FormError } from "./form-error";

const SIGN_IN_PATH = "/sign-in?next=/account";

const isSignedOut = (error: unknown) =>
  error instanceof ApiError && error.status === 401;

export function AccountView() {
  const router = useRouter();
  const { data: user, error, refetch } = useCurrentUser();
  const signOut = useSignOut();
  const signedOut = isSignedOut(error);

  useEffect(() => {
    if (signedOut) router.replace(SIGN_IN_PATH);
  }, [signedOut, router]);

  if (error && !signedOut) {
    return (
      <div className="flex flex-col gap-4">
        <FormError error={describeError(error)} />
        <Button
          variant="outline"
          className="w-fit"
          onClick={() => void refetch()}
        >
          <RotateCw aria-hidden="true" />
          Try again
        </Button>
      </div>
    );
  }

  if (!user) {
    return <AccountSkeleton />;
  }

  const details = [
    { label: "Name", value: `${user.firstName} ${user.lastName}` },
    { label: "Email", value: user.email },
    { label: "Role", value: ROLE_LABELS[user.role] },
  ];

  return (
    <div className="flex flex-col gap-6">
      <dl className="flex flex-col gap-4">
        {details.map(({ label, value }) => (
          <div key={label} className="flex flex-col gap-1 sm:flex-row sm:gap-4">
            <dt className="w-24 shrink-0 text-sm text-muted-foreground">
              {label}
            </dt>
            <dd className="text-sm break-all">{value}</dd>
          </div>
        ))}
      </dl>
      <Separator />
      <Button
        variant="outline"
        className="w-fit"
        disabled={signOut.isPending}
        onClick={() => signOut.mutate()}
      >
        {signOut.isPending ? (
          <Loader2 className="animate-spin" aria-hidden="true" />
        ) : (
          <LogOut aria-hidden="true" />
        )}
        Sign out
      </Button>
    </div>
  );
}

function AccountSkeleton() {
  return (
    <div
      className="flex flex-col gap-4"
      aria-busy="true"
      aria-label="Loading your account"
    >
      {[0, 1, 2].map((row) => (
        <Skeleton key={row} className="h-5 w-full max-w-xs" />
      ))}
    </div>
  );
}
