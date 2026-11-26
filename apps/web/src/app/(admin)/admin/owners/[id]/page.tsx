import type { Metadata } from "next";
import { OwnerDetailView } from "@/features/owners/components/owner-detail-view";

export const metadata: Metadata = { title: "Owner" };

export default async function AdminOwnerPage({
  params,
}: PageProps<"/admin/owners/[id]">) {
  const { id } = await params;
  return <OwnerDetailView id={id} mode="admin" />;
}
