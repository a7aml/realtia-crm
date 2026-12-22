"use client";

import { DataRequestMenu } from "@/features/privacy/components/data-request-menu";
import { ArrowLeft, Pencil, SlidersHorizontal, UserX } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactNode, useState } from "react";
import { EmptyState, SectionError } from "@/components/data-states";
import { DetailColumns } from "@/components/layout/detail-columns";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import {
  LISTING_TYPE_LABELS,
  PROPERTY_TYPE_LABELS,
} from "@/features/properties/types";
import { ApiError } from "@/lib/api-error";
import { formatDate, formatMoney, formatPhone } from "@/lib/format";
import { CLIENT_STATUS } from "@/lib/status-colors";
import { useClient } from "../hooks/use-clients";
import {
  CLIENTS_BASE_PATH,
  type ClientDetail,
  type ClientPreferences,
  type ClientsMode,
  clientName,
  INTENT_LABELS,
} from "../types";
import { ClientActionsMenu } from "./client-actions-menu";
import { ClientFormSheet } from "./client-form-sheet";
import { ClientPreferencesSheet } from "./client-preferences-sheet";
import { ClientStatusActions } from "./client-status-actions";
import { RelatedViewings } from "@/features/viewings/components/related-viewings";
import { RecordDocuments } from "@/features/documents/components/record-documents";
import { RecordTasks } from "@/features/tasks/components/record-tasks";
import { RecordActivities } from "@/features/activities/components/record-activities";
import { PortalLoginPanel } from "@/features/messages/components/portal-login-panel";
import { ClientSavedListings } from "@/features/portal/components/client-saved-listings";
import { HistoryLink } from "@/features/audit-log/components/history-link";

function Section({
  id,
  title,
  action,
  children,
}: {
  id: string;
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="flex min-w-0 flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <h2 id={id} className="text-lg font-semibold">
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function Rows({ rows }: { rows: { label: string; value: ReactNode }[] }) {
  return (
    <dl className="flex flex-col">
      {rows.map(({ label, value }, index) => (
        <div key={label}>
          {index > 0 && <Separator />}
          <div className="flex flex-col gap-1 py-3 sm:flex-row sm:gap-4">
            <dt className="w-40 shrink-0 text-sm text-muted-foreground">
              {label}
            </dt>
            <dd className="text-sm break-words whitespace-pre-line">{value}</dd>
          </div>
        </div>
      ))}
    </dl>
  );
}

const range = (
  min: string | number | null,
  max: string | number | null,
  show: (value: string | number) => string,
) => {
  if (min === null && max === null) return "Any";
  if (min !== null && max !== null) return `${show(min)} – ${show(max)}`;
  return min !== null
    ? `From ${show(min)}`
    : `Up to ${show(max as string | number)}`;
};

function preferenceRows(preferences: ClientPreferences) {
  const money = (value: string | number) =>
    formatMoney({
      amount: String(value),
      currency: preferences.currency ?? "SGD",
    });
  const join = (items: string[]) => (items.length ? items.join(", ") : "Any");
  return [
    {
      label: "Wants to",
      value: preferences.listingType
        ? LISTING_TYPE_LABELS[preferences.listingType]
        : "Buy or rent",
    },
    {
      label: "Budget",
      value: range(preferences.minBudget, preferences.maxBudget, money),
    },
    {
      label: "Property types",
      value: join(
        preferences.propertyTypes.map((type) => PROPERTY_TYPE_LABELS[type]),
      ),
    },
    { label: "Areas", value: join(preferences.areas) },
    {
      label: "Bedrooms",
      value: range(preferences.minBedrooms, preferences.maxBedrooms, String),
    },
    {
      label: "Bathrooms",
      value:
        preferences.minBathrooms === null
          ? "Any"
          : `From ${preferences.minBathrooms}`,
    },
    {
      label: "Size",
      value: range(
        preferences.minSizeSqm,
        preferences.maxSizeSqm,
        (value) => `${Number(value)} m²`,
      ),
    },
    { label: "Must haves", value: join(preferences.mustHaves) },
    {
      label: "Move-in date",
      value: preferences.moveInDate
        ? formatDate(`${preferences.moveInDate}T12:00:00Z`)
        : "Any",
    },
  ];
}

function Preferences({
  client,
  canEdit,
}: {
  client: ClientDetail;
  canEdit: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Section
      id="preferences-heading"
      title="Preferences"
      action={
        canEdit && (
          <Button variant="outline" onClick={() => setOpen(true)}>
            <SlidersHorizontal aria-hidden="true" />
            Edit preferences
          </Button>
        )
      }
    >
      {client.preferences ? (
        <Rows rows={preferenceRows(client.preferences)} />
      ) : (
        <EmptyState
          icon={SlidersHorizontal}
          title="No preferences yet"
          description="Record what the client is looking for to find matching listings."
        />
      )}
      {canEdit && (
        <ClientPreferencesSheet
          clientId={client.id}
          preferences={client.preferences}
          open={open}
          onOpenChange={setOpen}
        />
      )}
    </Section>
  );
}

function BackLink({ mode }: { mode: ClientsMode }) {
  return (
    <Button
      variant="ghost"
      className="-ml-3 w-fit"
      render={<Link href={CLIENTS_BASE_PATH[mode]} />}
    >
      <ArrowLeft aria-hidden="true" />
      All clients
    </Button>
  );
}

/** One client: contact, status, preferences and viewings (clients.md §7). */
export function ClientDetailView({
  id,
  mode,
}: {
  id: string;
  mode: ClientsMode;
}) {
  const router = useRouter();
  const client = useClient(id);
  const [editing, setEditing] = useState(false);

  if (client.error instanceof ApiError && client.error.status === 404) {
    return (
      <div className="flex flex-col gap-4">
        <BackLink mode={mode} />
        <EmptyState
          icon={UserX}
          title="Client not found"
          description="This client may have been deleted, or belongs to another agent."
        />
      </div>
    );
  }
  if (client.error) {
    return (
      <div className="flex flex-col gap-4">
        <BackLink mode={mode} />
        <SectionError
          error={client.error}
          onRetry={() => void client.refetch()}
        />
      </div>
    );
  }
  if (!client.data) {
    return (
      <div
        className="flex flex-col gap-8"
        aria-busy="true"
        aria-label="Loading client"
      >
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  const data = client.data;
  const status = CLIENT_STATUS[data.status];
  const canEdit = mode === "agent";
  const contactRows = [
    { label: "Looking for", value: INTENT_LABELS[data.intent] },
    { label: "Email", value: data.email ?? "—" },
    { label: "Phone", value: data.phone ? formatPhone(data.phone) : "—" },
    { label: "Lead source", value: data.leadSource.name },
    ...(mode === "admin"
      ? [
          {
            label: "Agent",
            value: data.agent ? clientName(data.agent) : "Unassigned",
          },
        ]
      : []),
    ...(data.lostReason
      ? [{ label: "Lost because", value: data.lostReason }]
      : []),
    { label: "Portal account", value: data.hasPortalAccount ? "Yes" : "No" },
    { label: "Added", value: formatDate(data.createdAt) },
    { label: "Notes", value: data.notes ?? "—" },
  ];

  return (
    <div className="flex w-full flex-col gap-8">
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <BackLink mode={mode} />
          {mode === "admin" && (
            <HistoryLink
              entityType="Client"
              entityId={data.id}
              name={clientName(data)}
            />
          )}
        </div>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-semibold">{clientName(data)}</h1>
            <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
          </div>
          {canEdit && (
            <div className="flex flex-wrap items-center gap-2">
              <ClientStatusActions client={data} />
              <Button onClick={() => setEditing(true)}>
                <Pencil aria-hidden="true" />
                Edit client
              </Button>
              <ClientActionsMenu
                client={data}
                onDeleted={() => router.replace(CLIENTS_BASE_PATH.agent)}
              />
            </div>
          )}
          {mode === "admin" && (
            <DataRequestMenu recordType="CLIENT" recordId={data.id} />
          )}
        </div>
      </div>
      <DetailColumns
        aside={
          <>
            <RecordTasks
              recordType="CLIENT"
              recordId={data.id}
              recordLabel={clientName(data)}
              mode={mode}
            />
            <RelatedViewings
              mode={mode}
              filter={{ clientId: data.id }}
              canBook={data.status === "LEAD" || data.status === "ACTIVE"}
            />
            <RecordActivities
              recordType="CLIENT"
              recordId={data.id}
              recordLabel={clientName(data)}
            />
            <RecordDocuments
              recordType="CLIENT"
              recordId={data.id}
              mode={mode}
            />
          </>
        }
      >
        <Section id="contact-heading" title="Contact">
          <Rows rows={contactRows} />
        </Section>
        <PortalLoginPanel kind="clients" recordId={data.id} mode={mode} />
        <Preferences client={data} canEdit={canEdit} />
        <ClientSavedListings clientId={data.id} mode={mode} />
      </DetailColumns>
      {canEdit && (
        <ClientFormSheet
          open={editing}
          onOpenChange={setEditing}
          client={data}
        />
      )}
    </div>
  );
}
