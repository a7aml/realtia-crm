import type { Metadata } from "next";
import { PrivacyRequestView } from "@/features/privacy/components/privacy-request-view";

export const metadata: Metadata = { title: "Data request" };

export default async function AdminPrivacyRequestPage({
  params,
}: PageProps<"/admin/privacy-requests/[id]">) {
  const { id } = await params;
  return <PrivacyRequestView id={id} />;
}
