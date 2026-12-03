import type { Metadata } from "next";
import { PortalAccount } from "@/features/portal/components/portal-account";

export const metadata: Metadata = {
  title: "Your account",
  robots: { index: false, follow: false },
};

export default function AccountPage() {
  return <PortalAccount />;
}
