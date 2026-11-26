import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthPage } from "@/features/auth/components/auth-page";
import { ChangePasswordForm } from "@/features/auth/components/change-password-form";
import { FormSkeleton } from "@/features/auth/components/form-skeleton";

export const metadata: Metadata = {
  title: "Set a new password",
  robots: { index: false, follow: false },
};

export default function ChangePasswordPage() {
  return (
    <AuthPage
      title="Set a new password"
      description="Choose a password only you know. Other devices will be signed out."
    >
      <Suspense fallback={<FormSkeleton />}>
        <ChangePasswordForm />
      </Suspense>
    </AuthPage>
  );
}
