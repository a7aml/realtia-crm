"use client";

import { DataRequestMenu } from "@/features/privacy/components/data-request-menu";
import { ArrowLeft, Building, Pencil, UserX } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactNode, useState } from "react";
import { EmptyState, SectionError } from "@/components/data-states";
import { DetailColumns } from "@/components/layout/detail-columns";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiError } from "@/lib/api-error";
import { formatDate, formatMoney, formatPhone } from "@/lib/format";
import { PROPERTY_STATUS } from "@/lib/status-colors";
import { useOwner } from "../hooks/use-owners";
import {
  OWNER_TYPE_LABELS,
  OWNERS_BASE_PATH,
  type OwnerDetail,
  type OwnersMode,
  ownerName,
} from "../types";
import { OwnerActionsMenu } from "./owner-actions-menu";
import { OwnerFormSheet } from "./owner-form-sheet";
import { RecordDocuments } from "@/features/documents/components/record-documents";
import { RecordTasks } from "@/features/tasks/components/record-tasks";
import { RecordActivities } from "@/features/activities/components/record-activities";
import { PortalLoginPanel } from "@/features/messages/components/portal-login-panel";
import { HistoryLink } from "@/features/audit-log/components/history-link";

function BackLink({ mode }: { mode: OwnersMode }) {
  return (
    <Button
      variant="ghost"
      className="-ml-3 w-fit"
      render={<Link href={OWNERS_BASE_PATH[mode]} />}
    >
      <ArrowLeft aria-hidden="true" />
      All owners
    </Button>
  );
}

function Section({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="flex min-w-0 flex-col gap-4">
      <h2 id={id} className="text-lg font-semibold">
        {title}
      </h2>
      {children}
    </section>
  );
}

function ContactDetails({
  owner,
  mode,
}: {
  owner: OwnerDetail;
  mode: OwnersMode;
}) {
  const rows = [
    { label: "Type", value: OWNER_TYPE_LABELS[owner.type] },
    { label: "Email", value: owner.email ?? "—" },
    { label: "Phone", value: owner.phone ? formatPhone(owner.phone) : "—" },
    ...(mode === "admin"
      ? [
          {
            label: "Agent",
            value: owner.agent ? ownerName(owner.agent) : "Unassigned",
          },
        ]
      : []),
    { label: "Added", value: formatDate(owner.createdAt) },
    { label: "Notes", value: owner.notes ?? "—" },
  ];
  return (
    <Section id="contact-heading" title="Contact">
      <dl className="flex flex-col">
        {rows.map(({ label, value }, index) => (
          <div key={label}>
            {index > 0 && <Separator />}
            <div className="flex flex-col gap-1 py-3 sm:flex-row sm:gap-4">
              <dt className="w-40 shrink-0 text-sm text-muted-foreground">
                {label}
              </dt>
              <dd className="text-sm break-words whitespace-pre-line">
                {value}
              </dd>
            </div>
          </div>
        ))}
      </dl>
    </Section>
  );
}

function OwnerProperties({ owner }: { owner: OwnerDetail }) {
  return (
    <Section id="properties-heading" title="Properties">
      {owner.properties.length === 0 ? (
        <EmptyState
          icon={Building}
          title="No properties yet"
          description="Properties you list for this owner appear here."
        />
      ) : (
        <ul className="flex flex-col">
          {owner.properties.map((property, index) => {
            const status = PROPERTY_STATUS[property.status];
            return (
              <li key={property.id}>
                {index > 0 && <Separator />}
                <div className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="flex flex-col gap-1">
                    <span className="text-sm font-medium">
                      {property.title}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      For {property.listingType === "SALE" ? "sale" : "rent"}
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-sm tabular-nums">
                      {formatMoney(property.price)}
                    </span>
                    <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Section>
  );
}

function DetailSkeleton() {
  return (
    <div
      className="flex flex-col gap-8"
      aria-busy="true"
      aria-label="Loading owner"
    >
      <Skeleton className="h-8 w-64" />
      <Skeleton className="h-64 w-full" />
      <Skeleton className="h-32 w-full" />
    </div>
  );
}

interface OwnerDetailViewProps {
  id: string;
  mode: OwnersMode;
}

/** One owner: contact, properties and activity (owners.md §5). */
export function OwnerDetailView({ id, mode }: OwnerDetailViewProps) {
  const router = useRouter();
  const owner = useOwner(id);
  const [editing, setEditing] = useState(false);

  if (owner.error instanceof ApiError && owner.error.status === 404) {
    return (
      <div className="flex flex-col gap-4">
        <BackLink mode={mode} />
        <EmptyState
          icon={UserX}
          title="Owner not found"
          description="This owner may have been deleted, or belongs to another agent."
        />
      </div>
    );
  }
  if (owner.error) {
    return (
      <div className="flex flex-col gap-4">
        <BackLink mode={mode} />
        <SectionError
          error={owner.error}
          onRetry={() => void owner.refetch()}
        />
      </div>
    );
  }
  if (!owner.data) return <DetailSkeleton />;

  const data = owner.data;
  return (
    <div className="flex w-full flex-col gap-8">
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <BackLink mode={mode} />
          {mode === "admin" && (
            <HistoryLink
              entityType="Owner"
              entityId={data.id}
              name={ownerName(data)}
            />
          )}
        </div>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h1 className="text-2xl font-semibold">{ownerName(data)}</h1>
            <p className="text-sm text-muted-foreground">
              {OWNER_TYPE_LABELS[data.type]}
            </p>
          </div>
          {mode === "agent" && (
            <div className="flex items-center gap-2">
              <Button onClick={() => setEditing(true)}>
                <Pencil aria-hidden="true" />
                Edit owner
              </Button>
              <OwnerActionsMenu
                owner={data}
                onDeleted={() => router.replace(OWNERS_BASE_PATH.agent)}
              />
            </div>
          )}
          {mode === "admin" && (
            <DataRequestMenu recordType="OWNER" recordId={data.id} />
          )}
        </div>
      </div>
      <DetailColumns
        aside={
          <>
            <RecordTasks
              recordType="OWNER"
              recordId={data.id}
              recordLabel={ownerName(data)}
              mode={mode}
            />
            <RecordActivities
              recordType="OWNER"
              recordId={data.id}
              recordLabel={ownerName(data)}
            />
            <RecordDocuments
              recordType="OWNER"
              recordId={data.id}
              mode={mode}
            />
          </>
        }
      >
        <ContactDetails owner={data} mode={mode} />
        <PortalLoginPanel kind="owners" recordId={data.id} mode={mode} />
        <OwnerProperties owner={data} />
      </DetailColumns>
      {mode === "agent" && (
        <OwnerFormSheet open={editing} onOpenChange={setEditing} owner={data} />
      )}
    </div>
  );
}
