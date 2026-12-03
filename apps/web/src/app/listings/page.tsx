import type { Metadata } from "next";
import { PortalFrame } from "@/features/portal/components/portal-frame";
import { ListingsView } from "@/features/portal/components/listings-view";

export const metadata: Metadata = {
  title: "Homes for sale and rent",
  description: "Browse homes for sale and rent, checked by our agents.",
};

/** Public: no sign-in needed (client-portal.md §2). */
export default function ListingsPage() {
  return (
    <PortalFrame width="max-w-6xl">
      <ListingsView />
    </PortalFrame>
  );
}
