import type { Metadata } from "next";
import { DocumentsView } from "@/features/documents/components/documents-view";

export const metadata: Metadata = { title: "Documents" };

export default function AdminDocumentsPage() {
  return <DocumentsView mode="admin" />;
}
