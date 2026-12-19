import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AuthPage } from "@/features/auth/components/auth-page";
import { FormSkeleton } from "@/features/auth/components/form-skeleton";
import { SignInForm } from "@/features/auth/components/sign-in-form";

export const metadata: Metadata = { title: "Sign in" };

export default function SignInPage() {
  return (
    <AuthPage
      variant="card"
      title="Sign in"
      description="Use the email and password of your Realtia account."
      footer={
        <>
          New to Realtia?{" "}
          <Link
            href="/sign-up"
            className="text-primary underline-offset-4 hover:underline"
          >
            Create an account
          </Link>
        </>
      }
    >
      {/* The form reads ?next= from the URL, so it renders in the browser. */}
      <Suspense fallback={<FormSkeleton />}>
        <SignInForm scope="portal" />
      </Suspense>
    </AuthPage>
  );
}
