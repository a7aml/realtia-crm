import type { Metadata } from "next";
import { OwnerViewingsView } from "@/features/owner-portal/components/owner-pages";

export const metadata: Metadata = { title: "Viewings" };

export default function OwnerViewingsPage() {
  return <OwnerViewingsView />;
}
