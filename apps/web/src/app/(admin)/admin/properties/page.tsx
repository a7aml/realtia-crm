import type { Metadata } from "next";
import { PropertiesView } from "@/features/properties/components/properties-view";

export const metadata: Metadata = { title: "Properties" };

export default function AdminPropertiesPage() {
  return <PropertiesView mode="admin" />;
}
