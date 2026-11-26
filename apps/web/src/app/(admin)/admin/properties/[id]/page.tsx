import type { Metadata } from "next";
import { PropertyDetailView } from "@/features/properties/components/property-detail-view";

export const metadata: Metadata = { title: "Listing" };

export default async function AdminPropertyPage({
  params,
}: PageProps<"/admin/properties/[id]">) {
  const { id } = await params;
  return <PropertyDetailView id={id} mode="admin" />;
}
