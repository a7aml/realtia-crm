import type { Metadata } from "next";
import { UnassignedWorkView } from "@/features/reassignment/components/unassigned-work-view";

export const metadata: Metadata = { title: "Unassigned work" };

export default function UnassignedWorkPage() {
  return <UnassignedWorkView />;
}
