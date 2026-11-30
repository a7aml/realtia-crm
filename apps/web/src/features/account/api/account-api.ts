import { apiRequest } from "@/lib/api-client";
import type { UploadTicket } from "@/features/properties/types";
import type { Account, AccountChanges, Session } from "../types";

export const accountApi = {
  get: () => apiRequest<Account>("/account"),
  update: (changes: AccountChanges) =>
    apiRequest<Account>("/account", { method: "PATCH", body: changes }),
  avatarTicket: () =>
    apiRequest<UploadTicket>("/account/avatar/upload", { method: "POST" }),
  confirmAvatar: (storageKey: string) =>
    apiRequest<Account>("/account/avatar", {
      method: "PUT",
      body: { storageKey },
    }),
  removeAvatar: () =>
    apiRequest<Account>("/account/avatar", { method: "DELETE" }),
  sessions: () => apiRequest<Session[]>("/auth/sessions"),
  revokeSession: (id: string) =>
    apiRequest<{ revoked: number }>(`/auth/sessions/${id}`, {
      method: "DELETE",
    }),
  revokeOtherSessions: () =>
    apiRequest<{ revoked: number }>("/auth/sessions/revoke-others", {
      method: "POST",
    }),
};
