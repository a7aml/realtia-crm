"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { uploadToStorage } from "@/features/properties/api/upload-photo";
import { accountApi } from "../api/account-api";
import type { Account, AccountChanges } from "../types";

export const ACCOUNT_KEY = ["account"] as const;
const SESSIONS_KEY = ["account", "sessions"] as const;

/** The signed-in staff member's own account (account.md). */
export function useAccount(enabled = true) {
  return useQuery({ queryKey: ACCOUNT_KEY, queryFn: accountApi.get, enabled });
}

/** Every account change answers with the fresh account; keep it in the cache. */
function useAccountMutation<T>(mutationFn: (input: T) => Promise<Account>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: (account) => {
      queryClient.setQueryData(ACCOUNT_KEY, account);
      // The name in the top bar comes from the signed-in user.
      void queryClient.invalidateQueries({ queryKey: ["auth", "me"] });
    },
  });
}

export function useUpdateAccount() {
  return useAccountMutation((changes: AccountChanges) =>
    accountApi.update(changes),
  );
}

/** Signed ticket → straight to storage → the API checks and saves it. */
export function useUploadAvatar() {
  return useAccountMutation(async (file: File) => {
    const ticket = await accountApi.avatarTicket();
    await uploadToStorage(ticket, file);
    return accountApi.confirmAvatar(ticket.storageKey);
  });
}

export function useRemoveAvatar() {
  return useAccountMutation(() => accountApi.removeAvatar());
}

export function useSessions() {
  return useQuery({ queryKey: SESSIONS_KEY, queryFn: accountApi.sessions });
}

function useSessionMutation<T>(mutationFn: (input: T) => Promise<unknown>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSettled: () => queryClient.invalidateQueries({ queryKey: SESSIONS_KEY }),
  });
}

export function useRevokeSession() {
  return useSessionMutation((id: string) => accountApi.revokeSession(id));
}

export function useRevokeOtherSessions() {
  return useSessionMutation(() => accountApi.revokeOtherSessions());
}
