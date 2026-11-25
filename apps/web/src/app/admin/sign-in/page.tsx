import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthPage } from "@/features/auth/components/auth-page";
import { FormSkeleton } from "@/features/auth/components/form-skeleton";
import { SignInForm } from "@/features/auth/components/sign-in-form";

// Not linked from anywhere and excluded from search engines. The real
// protection is on the API: this endpoint accepts admin accounts only.
export const metadata: Metadata = {
  title: "Admin sign-in",
  robots: { index: false, follow: false },
};

export default function AdminSignInPage() {
  return (
    <AuthPage title="Admin sign-in">
      <Suspense fallback={<FormSkeleton />}>
        <SignInForm scope="admin" />
      </Suspense>
    </AuthPage>
  );
}
