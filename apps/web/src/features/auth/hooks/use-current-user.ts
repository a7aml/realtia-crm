"use client";

import { useQuery } from "@tanstack/react-query";
import { authApi } from "../api/auth-api";

export const CURRENT_USER_KEY = ["auth", "me"] as const;

/** The signed-in user, refreshing the session once if the access token expired. */
export function useCurrentUser() {
  return useQuery({
    queryKey: CURRENT_USER_KEY,
    queryFn: authApi.me,
    retry: false,
  });
}
