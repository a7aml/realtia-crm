import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { ClientDealView } from "@/features/portal/components/client-deals";

export const metadata: Metadata = { title: "Deal" };

async function DealFromParams({
  params,
}: {
  params: PageProps<"/portal/deals/[id]">["params"];
}) {
  const { id } = await params;
  return <ClientDealView id={id} />;
}

export default function ClientDealPage({
  params,
}: PageProps<"/portal/deals/[id]">) {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full" />}>
      <DealFromParams params={params} />
    </Suspense>
  );
}
