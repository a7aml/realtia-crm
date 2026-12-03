import type { Metadata } from "next";
import { ClientDealsView } from "@/features/portal/components/client-deals";

export const metadata: Metadata = { title: "Your deals" };

export default function ClientDealsPage() {
  return <ClientDealsView />;
}
