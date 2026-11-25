"use client";

import { useMutation } from "@tanstack/react-query";
import { CircleCheck, Loader2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { buttonVariants } from "@/components/ui/button";
import { authApi } from "../api/auth-api";
import { describeError } from "../error-messages";
import { FormError } from "./form-error";
import { ResendForm } from "./resend-form";

/** Reads `#token=` and removes it from the address bar and browser history. */
function takeTokenFromUrl(): string | null {
  const token = new URLSearchParams(window.location.hash.slice(1)).get("token");
  window.history.replaceState(null, "", window.location.pathname);
  return token;
}

/** The page was opened without the link's token (e.g. typed in by hand). */
class MissingLinkError extends Error {}

const MISSING_LINK_MESSAGE = {
  message: "This page needs the link from your email. Request a new one below.",
};

function confirmEmail(token: string | null) {
  return token
    ? authApi.verifyEmail(token)
    : Promise.reject(new MissingLinkError());
}

export function VerifyEmailView() {
  const verify = useMutation({ mutationFn: confirmEmail });
  const started = useRef(false);

  useEffect(() => {
    // Runs once, even when React runs effects twice in development:
    // each link works only one time.
    if (started.current) return;
    started.current = true;
    verify.mutate(takeTokenFromUrl());
  }, [verify]);

  if (verify.isSuccess) {
    return (
      <div role="status" className="flex flex-col gap-4">
        <CircleCheck className="size-6 text-primary" aria-hidden="true" />
        <p className="text-sm">Your email is confirmed. You can sign in now.</p>
        <Link
          href="/sign-in"
          className={buttonVariants({ className: "w-fit" })}
        >
          Sign in
        </Link>
      </div>
    );
  }

  if (verify.isError) {
    return (
      <div className="flex flex-col gap-6">
        <FormError
          error={
            verify.error instanceof MissingLinkError
              ? MISSING_LINK_MESSAGE
              : describeError(verify.error)
          }
        />
        <ResendForm />
      </div>
    );
  }

  return (
    <p
      role="status"
      className="flex items-center gap-2 text-sm text-muted-foreground"
    >
      <Loader2 className="size-4 animate-spin" aria-hidden="true" />
      Confirming your email…
    </p>
  );
}
