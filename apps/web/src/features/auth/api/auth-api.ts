import { apiRequest } from "@/lib/api-client";
import type { SignInValues, SignUpValues } from "../schemas/auth-schemas";
import type { CurrentUser, SignInScope } from "../types";

interface UserResponse {
  user: CurrentUser;
}

const SIGN_IN_PATHS: Record<SignInScope, string> = {
  portal: "/auth/sign-in",
  admin: "/auth/admin/sign-in",
};

export const authApi = {
  async me(): Promise<CurrentUser> {
    return (await apiRequest<UserResponse>("/auth/me")).user;
  },

  async signIn(values: SignInValues, scope: SignInScope): Promise<CurrentUser> {
    const response = await apiRequest<UserResponse>(SIGN_IN_PATHS[scope], {
      method: "POST",
      body: values,
    });
    return response.user;
  },

  /** Creates the account and signs it in (sets the session cookies). */
  async signUp(values: SignUpValues): Promise<CurrentUser> {
    const response = await apiRequest<UserResponse>("/auth/sign-up", {
      method: "POST",
      body: values,
    });
    return response.user;
  },

  /** Replaces the password and starts a fresh session (other devices are signed out). */
  async changePassword(values: {
    currentPassword: string;
    newPassword: string;
  }): Promise<CurrentUser> {
    const response = await apiRequest<UserResponse>("/auth/change-password", {
      method: "POST",
      body: values,
    });
    return response.user;
  },

  signOut(): Promise<void> {
    return apiRequest("/auth/sign-out", { method: "POST" });
  },
};
