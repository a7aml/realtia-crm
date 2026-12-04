import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { OwnerPropertyView } from "@/features/owner-portal/components/owner-pages";

export const metadata: Metadata = { title: "Property" };

async function PropertyFromParams({
  params,
}: {
  params: PageProps<"/owner/properties/[id]">["params"];
}) {
  const { id } = await params;
  return <OwnerPropertyView id={id} />;
}

export default function OwnerPropertyPage({
  params,
}: PageProps<"/owner/properties/[id]">) {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full" />}>
      <PropertyFromParams params={params} />
    </Suspense>
  );
}
