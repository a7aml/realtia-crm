import type { Metadata } from "next";
import { ViewingsView } from "@/features/viewings/components/viewings-view";

export const metadata: Metadata = { title: "Viewings" };

export default function AdminViewingsPage() {
  return <ViewingsView mode="admin" />;
}
