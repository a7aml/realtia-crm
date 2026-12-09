import type { Metadata } from "next";
import { PrivacyRequestsView } from "@/features/privacy/components/privacy-requests-view";

export const metadata: Metadata = { title: "Data requests" };

export default function AdminPrivacyRequestsPage() {
  return <PrivacyRequestsView />;
}
