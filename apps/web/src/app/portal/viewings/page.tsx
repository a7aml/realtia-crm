import type { Metadata } from "next";
import { ClientViewingsView } from "@/features/portal/components/client-pages";

export const metadata: Metadata = { title: "Viewings" };

export default function ClientViewingsPage() {
  return <ClientViewingsView />;
}
