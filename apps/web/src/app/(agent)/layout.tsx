import type { Metadata } from "next";
import { AgentShell } from "@/components/layout/agent-shell";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default function AgentLayout({ children }: LayoutProps<"/">) {
  return <AgentShell>{children}</AgentShell>;
}
