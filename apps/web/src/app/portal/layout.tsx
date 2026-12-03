import type { Metadata } from "next";
import { ClientPortalShell } from "@/features/portal/components/client-portal-shell";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

/** The client's own pages (client-portal.md §2): clients only. */
export default function ClientPortalLayout({
  children,
}: LayoutProps<"/portal">) {
  return <ClientPortalShell>{children}</ClientPortalShell>;
}
