import type { Metadata } from "next";
import { ViewingsView } from "@/features/viewings/components/viewings-view";

export const metadata: Metadata = { title: "Viewings" };

export default function ViewingsPage() {
  return <ViewingsView mode="agent" />;
}
