import type { Metadata } from "next";
import { ClientDetailView } from "@/features/clients/components/client-detail-view";

export const metadata: Metadata = { title: "Client" };

export default async function ClientPage({
  params,
}: PageProps<"/clients/[id]">) {
  const { id } = await params;
  return <ClientDetailView id={id} mode="agent" />;
}
