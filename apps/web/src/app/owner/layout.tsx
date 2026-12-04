import type { Metadata } from "next";
import { OwnerPortalShell } from "@/features/owner-portal/components/owner-portal-shell";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

/** The owner's own pages (owner-portal.md §2): owners only. */
export default function OwnerPortalLayout({ children }: LayoutProps<"/owner">) {
  return <OwnerPortalShell>{children}</OwnerPortalShell>;
}
