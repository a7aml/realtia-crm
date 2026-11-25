import type { Metadata } from "next";
import { AuthPage } from "@/features/auth/components/auth-page";
import { VerifyEmailView } from "@/features/auth/components/verify-email-view";

export const metadata: Metadata = {
  title: "Confirm your email",
  robots: { index: false, follow: false },
};

export default function VerifyEmailPage() {
  return (
    <AuthPage title="Confirm your email">
      <VerifyEmailView />
    </AuthPage>
  );
}
