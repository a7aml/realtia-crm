import type { Metadata } from "next";
import { OwnersView } from "@/features/owners/components/owners-view";

export const metadata: Metadata = { title: "Owners" };

export default function AdminOwnersPage() {
  return <OwnersView mode="admin" />;
}
