import type { Metadata } from "next";
import { LeadSourcesView } from "@/features/lead-sources/components/lead-sources-view";

export const metadata: Metadata = { title: "Lead sources" };

export default function LeadSourcesPage() {
  return <LeadSourcesView />;
}
