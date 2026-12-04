import type { Metadata } from "next";
import { OwnerDocumentsView } from "@/features/owner-portal/components/owner-pages";

export const metadata: Metadata = { title: "Your documents" };

export default function OwnerDocumentsPage() {
  return <OwnerDocumentsView />;
}
