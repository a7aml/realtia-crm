import type { Metadata } from "next";
import { DealDetailView } from "@/features/deals/components/deal-detail-view";

export const metadata: Metadata = { title: "Deal" };

export default async function DealPage({ params }: PageProps<"/deals/[id]">) {
  const { id } = await params;
  return <DealDetailView id={id} mode="agent" />;
}
