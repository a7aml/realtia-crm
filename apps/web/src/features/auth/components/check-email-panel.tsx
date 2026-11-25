"use client";

import { MailCheck } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { useResendVerification } from "../hooks/use-resend-verification";

/**
 * Shown after sign-up. Worded the same whether or not the email already had
 * an account, so it reveals nothing about who is registered.
 */
export function CheckEmailPanel({ email }: { email: string }) {
  const resend = useResendVerification();
  return (
    <div role="status" className="flex flex-col gap-4">
      <MailCheck className="size-6 text-primary" aria-hidden="true" />
      <div className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">Check your email</h2>
        <p className="text-sm text-muted-foreground">
          We sent a link to{" "}
          <span className="font-medium text-foreground">{email}</span>. Open it
          to confirm your address and finish creating your account.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <Button
          type="button"
          variant="outline"
          disabled={resend.isPending}
          onClick={() => resend.mutate(email)}
        >
          Send the link again
        </Button>
        <Link
          href="/sign-in"
          className="text-sm text-primary underline-offset-4 hover:underline"
        >
          Go to sign in
        </Link>
      </div>
    </div>
  );
}
