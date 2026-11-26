import type { Metadata } from "next";
import { EditPropertyView } from "@/features/properties/components/property-form-page";

export const metadata: Metadata = { title: "Edit listing" };

export default async function EditPropertyPage({
  params,
}: PageProps<"/properties/[id]/edit">) {
  const { id } = await params;
  return <EditPropertyView id={id} />;
}
