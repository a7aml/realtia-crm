import type { Metadata } from "next";
import { BrandLink } from "@/components/brand-link";
import { AccountView } from "@/features/auth/components/account-view";

export const metadata: Metadata = {
  title: "Your account",
  robots: { index: false, follow: false },
};

export default function AccountPage() {
  return (
    <div className="flex flex-1 flex-col">
      <header className="border-b px-4 py-4 sm:px-8">
        <BrandLink />
      </header>
      <main className="flex-1 px-4 py-8 sm:px-8">
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-8">
          <div className="flex flex-col gap-2">
            <h1 className="text-2xl font-semibold">Your account</h1>
            <p className="text-sm text-muted-foreground">
              Your workspace will appear here as features are added.
            </p>
          </div>
          <AccountView />
        </div>
      </main>
    </div>
  );
}
