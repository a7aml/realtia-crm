import type { Metadata } from "next";
import { NewPropertyView } from "@/features/properties/components/property-form-page";

export const metadata: Metadata = { title: "New listing" };

export default function NewPropertyPage() {
  return <NewPropertyView />;
}
