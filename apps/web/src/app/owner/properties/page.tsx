import type { Metadata } from "next";
import { OwnerPropertiesView } from "@/features/owner-portal/components/owner-pages";

export const metadata: Metadata = { title: "Your properties" };

export default function OwnerPropertiesPage() {
  return <OwnerPropertiesView />;
}
