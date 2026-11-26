"use client";

import { ArrowLeft, Lock } from "lucide-react";
import Link from "next/link";
import { EmptyState, SectionError } from "@/components/data-states";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useProperty } from "../hooks/use-properties";
import { isClosed } from "../types";
import { PropertyForm } from "./property-form";

function Header({ title, backHref }: { title: string; backHref: string }) {
  return (
    <div className="flex flex-col gap-2">
      <Button
        variant="ghost"
        className="-ml-3 w-fit"
        render={<Link href={backHref} />}
      >
        <ArrowLeft aria-hidden="true" />
        Back
      </Button>
      <h1 className="text-2xl font-semibold">{title}</h1>
    </div>
  );
}

export function NewPropertyView() {
  return (
    <div className="flex w-full flex-col gap-8">
      <Header title="New listing" backHref="/properties" />
      <PropertyForm />
    </div>
  );
}

/** Only the agent's own listing, and not once it is sold or rented. */
export function EditPropertyView({ id }: { id: string }) {
  const property = useProperty(id);
  const backHref = `/properties/${id}`;
  if (property.error) {
    return (
      <div className="flex flex-col gap-4">
        <Header title="Edit listing" backHref="/properties" />
        <SectionError
          error={property.error}
          onRetry={() => void property.refetch()}
        />
      </div>
    );
  }
  if (!property.data) {
    return (
      <div
        className="flex flex-col gap-6"
        aria-busy="true"
        aria-label="Loading listing"
      >
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-96 w-full max-w-3xl" />
      </div>
    );
  }
  if (!property.data.isMine || isClosed(property.data.status)) {
    return (
      <div className="flex flex-col gap-4">
        <Header title="Edit listing" backHref={backHref} />
        <EmptyState
          icon={Lock}
          title="This listing can't be edited"
          description="Only your own listings can be edited, and not once they are sold or rented."
        />
      </div>
    );
  }
  return (
    <div className="flex w-full flex-col gap-8">
      <Header title={`Edit ${property.data.title}`} backHref={backHref} />
      <PropertyForm property={property.data} />
    </div>
  );
}
