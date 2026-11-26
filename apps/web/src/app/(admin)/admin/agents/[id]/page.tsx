import type { Metadata } from "next";
import { AgentDetailView } from "@/features/agents/components/agent-detail-view";

export const metadata: Metadata = { title: "Agent" };

export default async function AgentPage({
  params,
}: PageProps<"/admin/agents/[id]">) {
  const { id } = await params;
  return <AgentDetailView id={id} />;
}
