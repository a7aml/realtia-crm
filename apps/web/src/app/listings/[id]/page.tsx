import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { ListingDetail } from "@/features/portal/components/listing-detail";
import { PortalFrame } from "@/features/portal/components/portal-frame";

export const metadata: Metadata = { title: "Listing" };

/** The id is known only at request time, so it sits in a Suspense boundary. */
async function ListingFromParams({
  params,
}: {
  params: PageProps<"/listings/[id]">["params"];
}) {
  const { id } = await params;
  return <ListingDetail id={id} />;
}

/** Public: no sign-in needed (client-portal.md §2). */
export default function ListingPage({ params }: PageProps<"/listings/[id]">) {
  return (
    <PortalFrame width="max-w-6xl">
      <Suspense fallback={<Skeleton className="h-96 w-full" />}>
        <ListingFromParams params={params} />
      </Suspense>
    </PortalFrame>
  );
}
