import type { Metadata } from "next";
import { OwnersView } from "@/features/owners/components/owners-view";

export const metadata: Metadata = { title: "Owners" };

export default function OwnersPage() {
  return <OwnersView mode="agent" />;
}
