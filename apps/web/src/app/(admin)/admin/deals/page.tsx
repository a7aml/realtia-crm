import type { Metadata } from "next";
import { DealsView } from "@/features/deals/components/deals-view";

export const metadata: Metadata = { title: "Deals" };

export default function AdminDealsPage() {
  return <DealsView mode="admin" />;
}
