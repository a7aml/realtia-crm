"use client";

import { ArrowLeft, Building, Ellipsis, Pencil, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { EmptyState, SectionError } from "@/components/data-states";
import { DetailColumns } from "@/components/layout/detail-columns";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiError } from "@/lib/api-error";
import { PROPERTY_STATUS } from "@/lib/status-colors";
import { formatFacts, formatListingPrice } from "../format";
import { useProperty } from "../hooks/use-properties";
import {
  isClosed,
  PROPERTIES_BASE_PATH,
  type PropertiesMode,
  type PropertyDetail,
} from "../types";
import { PropertyDeleteDialog } from "./property-delete-dialog";
import { PropertyGallery } from "./property-gallery";
import { PropertyPhotoManager } from "./property-photo-manager";
import { RelatedViewings } from "@/features/viewings/components/related-viewings";
import { PropertyContacts, PropertyFacts } from "./property-sections";
import { PropertyStatusActions } from "./property-status-actions";
import { RecordDocuments } from "@/features/documents/components/record-documents";
import { RecordTasks } from "@/features/tasks/components/record-tasks";
import { RecordActivities } from "@/features/activities/components/record-activities";
import { HistoryLink } from "@/features/audit-log/components/history-link";

function BackLink({ mode }: { mode: PropertiesMode }) {
  return (
    <Button
      variant="ghost"
      className="-ml-3 w-fit"
      render={<Link href={PROPERTIES_BASE_PATH[mode]} />}
    >
      <ArrowLeft aria-hidden="true" />
      All listings
    </Button>
  );
}

/** Edit, status moves and delete: the agent's own, open listing only. */
function OwnListingActions({ property }: { property: PropertyDetail }) {
  const router = useRouter();
  const [isDeleting, setIsDeleting] = useState(false);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <PropertyStatusActions property={property} />
      <Button
        variant="outline"
        render={<Link href={`/properties/${property.id}/edit`} />}
      >
        <Pencil aria-hidden="true" />
        Edit
      </Button>
      {property.status === "DRAFT" && (
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button variant="ghost" size="icon" aria-label="More actions" />
            }
          >
            <Ellipsis aria-hidden="true" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-44">
            <DropdownMenuItem
              variant="destructive"
              onClick={() => setIsDeleting(true)}
            >
              <Trash2 aria-hidden="true" />
              Delete draft
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      <PropertyDeleteDialog
        property={property}
        open={isDeleting}
        onOpenChange={setIsDeleting}
        onDeleted={() => router.replace(PROPERTIES_BASE_PATH.agent)}
      />
    </div>
  );
}

function DetailSkeleton() {
  return (
    <div
      className="flex flex-col gap-8"
      aria-busy="true"
      aria-label="Loading listing"
    >
      <Skeleton className="h-8 w-80" />
      <Skeleton className="aspect-[3/2] w-full" />
      <Skeleton className="h-64 w-full" />
    </div>
  );
}

/** One listing: photos, details, owner and viewings (properties.md §6). */
export function PropertyDetailView({
  id,
  mode,
}: {
  id: string;
  mode: PropertiesMode;
}) {
  const property = useProperty(id);

  if (property.error instanceof ApiError && property.error.status === 404) {
    return (
      <div className="flex flex-col gap-4">
        <BackLink mode={mode} />
        <EmptyState
          icon={Building}
          title="Listing not found"
          description="It may have been deleted or withdrawn, or it is another agent's draft."
        />
      </div>
    );
  }
  if (property.error) {
    return (
      <div className="flex flex-col gap-4">
        <BackLink mode={mode} />
        <SectionError
          error={property.error}
          onRetry={() => void property.refetch()}
        />
      </div>
    );
  }
  if (!property.data) return <DetailSkeleton />;

  const data = property.data;
  const status = PROPERTY_STATUS[data.status];
  const canEdit = mode === "agent" && data.isMine && !isClosed(data.status);
  return (
    <div className="flex w-full min-w-0 flex-col gap-8">
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <BackLink mode={mode} />
          {mode === "admin" && (
            <HistoryLink
              entityType="Property"
              entityId={data.id}
              name={data.title}
            />
          )}
        </div>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl font-semibold">{data.title}</h1>
              <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
            </div>
            <p className="text-lg font-semibold tabular-nums">
              {formatListingPrice(data.price, data.listingType)}
            </p>
            <p className="text-sm text-muted-foreground">
              {[formatFacts(data), data.district, data.city]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
          {canEdit && <OwnListingActions property={data} />}
        </div>
      </div>
      <DetailColumns
        aside={
          <>
            <RecordTasks
              recordType="PROPERTY"
              recordId={data.id}
              recordLabel={data.title}
              mode={mode}
            />
            <RelatedViewings
              mode={mode}
              filter={{ propertyId: data.id }}
              canBook={["AVAILABLE", "RESERVED", "UNDER_OFFER"].includes(
                data.status,
              )}
            />
            <RecordActivities
              recordType="PROPERTY"
              recordId={data.id}
              recordLabel={data.title}
            />
            <RecordDocuments
              recordType="PROPERTY"
              recordId={data.id}
              mode={mode}
            />
          </>
        }
      >
        <PropertyGallery photos={data.photos} title={data.title} />
        {canEdit && <PropertyPhotoManager property={data} />}
        <PropertyFacts property={data} />
        <PropertyContacts property={data} mode={mode} />
      </DetailColumns>
    </div>
  );
}
