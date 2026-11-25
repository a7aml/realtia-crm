"use client";

import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { authApi } from "../api/auth-api";

/** Requests a new confirmation link. The API answers the same for any email. */
export function useResendVerification() {
  return useMutation({
    mutationFn: authApi.resendVerification,
    onSuccess: () => {
      toast.success("If this email needs confirming, we sent a new link.");
    },
  });
}
