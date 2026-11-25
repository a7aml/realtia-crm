import { apiRequest } from "@/lib/api-client";
import type { SignInValues, SignUpValues } from "../schemas/auth-schemas";
import type { CurrentUser, SignInScope } from "../types";

interface UserResponse {
  user: CurrentUser;
}

interface MessageResponse {
  message: string;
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

  signUp(values: SignUpValues): Promise<MessageResponse> {
    return apiRequest("/auth/sign-up", { method: "POST", body: values });
  },

  signOut(): Promise<void> {
    return apiRequest("/auth/sign-out", { method: "POST" });
  },

  verifyEmail(token: string): Promise<MessageResponse> {
    return apiRequest("/auth/verify-email", {
      method: "POST",
      body: { token },
    });
  },

  resendVerification(email: string): Promise<MessageResponse> {
    return apiRequest("/auth/verify-email/resend", {
      method: "POST",
      body: { email },
    });
  },
};
