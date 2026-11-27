import type { Metadata } from "next";
import { CommissionsView } from "@/features/commissions/components/commissions-view";

export const metadata: Metadata = { title: "Commissions" };

export default function CommissionsPage() {
  return <CommissionsView mode="agent" />;
}
