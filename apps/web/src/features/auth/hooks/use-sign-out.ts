"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { toast } from "@/lib/toast";
import { authApi } from "../api/auth-api";
import { describeError } from "../error-messages";

/** Ends the session on the server, then forgets all cached user data. */
export function useSignOut() {
  const queryClient = useQueryClient();
  const router = useRouter();
  return useMutation({
    mutationFn: authApi.signOut,
    onSuccess: () => {
      queryClient.clear();
      toast.success("Signed out");
      router.replace("/");
    },
    onError: (error) => {
      toast.error(describeError(error).message, { duration: Infinity });
    },
  });
}
