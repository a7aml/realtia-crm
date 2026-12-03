import type { Metadata } from "next";
import { ClientDocumentsView } from "@/features/portal/components/client-deals";

export const metadata: Metadata = { title: "Your documents" };

export default function ClientDocumentsPage() {
  return <ClientDocumentsView />;
}
