import type { Metadata } from "next";
import { PortalHomeView } from "@/features/portal/components/client-pages";

export const metadata: Metadata = { title: "Home" };

export default function PortalHomePage() {
  return <PortalHomeView />;
}
