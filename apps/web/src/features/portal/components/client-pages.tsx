"use client";

import {
  CalendarDays,
  Heart,
  Loader2,
  MessageSquare,
  Settings2,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { EmptyState, SectionError } from "@/components/data-states";
import { StatusBadge } from "@/components/status-badge";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { FormError } from "@/features/auth/components/form-error";
import { describeError } from "@/features/auth/error-messages";
import { ClientPreferencesSheet } from "@/features/clients/components/client-preferences-sheet";
import { PROPERTY_TYPE_LABELS } from "@/features/properties/types";
import { formatDue } from "@/features/tasks/due";
import { formatMoney } from "@/lib/format";
import { DEAL_STAGE, VIEWING_STATUS } from "@/lib/status-colors";
import {
  savePortalPreferences,
  useCancelViewing,
  useClientViewings,
  usePortalHome,
  usePortalPreferences,
  useSaved,
} from "../api";
import { type ClientViewing, PORTAL_PATHS, type PortalAgent } from "../types";
import { ListingCard } from "./listing-card";

const LINK =
  "rounded-sm underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50";

function Heading({ title, text }: { title: string; text: string }) {
  return (
    <div className="flex flex-col gap-1">
      <h1 className="text-2xl font-semibold">{title}</h1>
      <p className="text-sm text-muted-foreground">{text}</p>
    </div>
  );
}

function AgentCard({ agent }: { agent: PortalAgent | null }) {
  if (!agent) {
    return (
      <div className="rounded-lg border bg-card p-4 text-sm text-muted-foreground">
        An agent will be assigned to you soon. Requesting a viewing connects you
        with that listing&apos;s agent.
      </div>
    );
  }
  return (
    <div className="flex items-center gap-3 rounded-lg border bg-card p-4">
      <Avatar className="size-12">
        {agent.avatarUrl && <AvatarImage src={agent.avatarUrl} alt="" />}
        <AvatarFallback>
          {agent.name
            .split(" ")
            .map((part) => part[0])
            .join("")
            .slice(0, 2)}
        </AvatarFallback>
      </Avatar>
      <div className="flex min-w-0 flex-col text-sm">
        <span className="text-xs text-muted-foreground">Your agent</span>
        <span className="font-medium">{agent.name}</span>
        <a href={`mailto:${agent.email}`} className={`truncate ${LINK}`}>
          {agent.email}
        </a>
        {agent.phone && (
          <a href={`tel:${agent.phone}`} className={LINK}>
            {agent.phone}
          </a>
        )}
      </div>
      <Button
        variant="outline"
        className="ml-auto"
        render={<Link href={PORTAL_PATHS.messages} />}
      >
        <MessageSquare aria-hidden="true" />
        Message
      </Button>
    </div>
  );
}

function ViewingLine({ viewing }: { viewing: ClientViewing }) {
  const status = VIEWING_STATUS[viewing.status];
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-1">
      <div className="flex flex-wrap items-center gap-2">
        <Link
          href={`/listings/${viewing.propertyId}`}
          className={`text-sm font-medium ${LINK}`}
        >
          {viewing.propertyTitle}
        </Link>
        <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
      </div>
      <span className="text-sm text-muted-foreground">
        {formatDue(viewing.scheduledAt)}
        {viewing.propertyDistrict && ` · ${viewing.propertyDistrict}`} · with{" "}
        {viewing.agentName}
      </span>
      {viewing.cancelReason && viewing.status === "CANCELLED" && (
        <span className="text-sm text-muted-foreground">
          Reason: {viewing.cancelReason}
        </span>
      )}
    </div>
  );
}

/** /portal: what's next for the client (client-portal.md §2). */
export function PortalHomeView() {
  const home = usePortalHome();
  if (home.error && !home.data) {
    return (
      <SectionError error={home.error} onRetry={() => void home.refetch()} />
    );
  }
  if (!home.data)
    return <Skeleton className="h-96 w-full" aria-label="Loading" />;
  const data = home.data;
  return (
    <div className="flex flex-col gap-8">
      <Heading
        title={`Welcome, ${data.me.firstName}`}
        text="Your viewings, deals and homes picked for you."
      />
      <AgentCard agent={data.me.agent} />
      <div className="grid gap-4 sm:grid-cols-3">
        {[
          {
            label: "Upcoming viewings",
            value: data.nextViewings.length,
            href: PORTAL_PATHS.viewings,
            icon: CalendarDays,
          },
          {
            label: "Saved homes",
            value: data.savedCount,
            href: PORTAL_PATHS.saved,
            icon: Heart,
          },
          {
            label: "Unread messages",
            value: data.unreadMessages,
            href: PORTAL_PATHS.messages,
            icon: MessageSquare,
          },
        ].map((tile) => (
          <Link
            key={tile.label}
            href={tile.href}
            className="flex items-center gap-3 rounded-lg border bg-card p-4 outline-none hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <tile.icon
              className="size-5 text-muted-foreground"
              aria-hidden="true"
            />
            <span className="flex flex-col">
              <span className="text-2xl font-semibold tabular-nums">
                {tile.value}
              </span>
              <span className="text-sm text-muted-foreground">
                {tile.label}
              </span>
            </span>
          </Link>
        ))}
      </div>
      {data.nextViewings.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">Next viewings</h2>
          <ul className="divide-y rounded-lg border bg-card">
            {data.nextViewings.map((viewing) => (
              <li key={viewing.id} className="p-4">
                <ViewingLine viewing={viewing} />
              </li>
            ))}
          </ul>
        </section>
      )}
      {data.deals.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">Your deals</h2>
          <ul className="divide-y rounded-lg border bg-card">
            {data.deals.map((deal) => {
              const stage = DEAL_STAGE[
                deal.stage as keyof typeof DEAL_STAGE
              ] ?? {
                label: deal.stage,
                tone: "neutral" as const,
              };
              return (
                <li
                  key={deal.id}
                  className="flex items-center justify-between gap-2 p-4"
                >
                  <span className="text-sm font-medium">
                    {deal.propertyTitle}
                  </span>
                  <StatusBadge tone={stage.tone}>{stage.label}</StatusBadge>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">Picked for you</h2>
          <Button
            variant="link"
            className="h-auto p-0"
            render={<Link href={PORTAL_PATHS.preferences} />}
          >
            {data.hasPreferences ? "Edit preferences" : "Set your preferences"}
          </Button>
        </div>
        {data.matches.length > 0 ? (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {data.matches.map((listing) => (
              <li key={listing.id}>
                <ListingCard listing={listing} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">
            {data.hasPreferences
              ? "No new homes match yet. We'll show them here as they're listed."
              : "Tell us what you're looking for to see homes that fit."}
          </p>
        )}
      </section>
    </div>
  );
}

/** /portal/saved (§2). */
export function SavedView() {
  const saved = useSaved();
  let body: React.ReactNode;
  if (saved.error && !saved.data) {
    body = (
      <SectionError error={saved.error} onRetry={() => void saved.refetch()} />
    );
  } else if (!saved.data) {
    body = (
      <Skeleton className="h-64 w-full" aria-label="Loading saved homes" />
    );
  } else if (saved.data.length === 0) {
    body = (
      <EmptyState
        icon={Heart}
        title="No saved homes yet"
        description="Tap the heart on a listing to keep it here."
        action={
          <Button
            variant="outline"
            render={<Link href={PORTAL_PATHS.listings} />}
          >
            Browse listings
          </Button>
        }
      />
    );
  } else {
    body = (
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {saved.data.map((listing) => (
          <li key={listing.id}>
            <ListingCard listing={listing} />
          </li>
        ))}
      </ul>
    );
  }
  return (
    <div className="flex flex-col gap-6">
      <Heading title="Saved homes" text="Homes you're keeping an eye on." />
      {body}
    </div>
  );
}

function CancelDialog({
  viewing,
  open,
  onOpenChange,
}: {
  viewing: ClientViewing;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const cancel = useCancelViewing();
  const [reason, setReason] = useState("");
  const [missing, setMissing] = useState(false);
  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          cancel.reset();
          setReason("");
          setMissing(false);
        }
        onOpenChange(next);
      }}
    >
      <AlertDialogContent className="sm:max-w-md">
        <AlertDialogHeader>
          <AlertDialogTitle>Cancel this viewing?</AlertDialogTitle>
          <AlertDialogDescription>
            {viewing.propertyTitle}, {formatDue(viewing.scheduledAt)}. Your
            agent is told at once.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <Field data-invalid={missing || undefined}>
          <FieldLabel htmlFor={`cancel-${viewing.id}`}>Reason</FieldLabel>
          <Textarea
            id={`cancel-${viewing.id}`}
            rows={3}
            maxLength={500}
            value={reason}
            placeholder="e.g. Found another place"
            aria-invalid={missing}
            onChange={(event) => {
              setReason(event.target.value);
              setMissing(false);
            }}
          />
          {missing && (
            <FieldError>Say why, in at least 3 characters.</FieldError>
          )}
        </Field>
        {cancel.error ? (
          <FormError error={describeError(cancel.error)} />
        ) : null}
        <AlertDialogFooter>
          <AlertDialogCancel>Keep it</AlertDialogCancel>
          <Button
            variant="destructive"
            disabled={cancel.isPending}
            onClick={() => {
              const text = reason.trim();
              if (text.length < 3) return setMissing(true);
              cancel.mutate(
                { id: viewing.id, reason: text },
                {
                  onSuccess: () => {
                    toast.success("Viewing cancelled");
                    onOpenChange(false);
                  },
                },
              );
            }}
          >
            {cancel.isPending && (
              <Loader2 className="animate-spin" aria-hidden="true" />
            )}
            Cancel viewing
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** /portal/viewings: upcoming and past; cancel with a reason (§3). */
export function ClientViewingsView() {
  const viewings = useClientViewings();
  const [cancelling, setCancelling] = useState<ClientViewing | null>(null);
  const all = viewings.data ?? [];
  // canCancel means requested or confirmed, and not started yet.
  const upcoming = all.filter((viewing) => viewing.canCancel).reverse();
  const past = all.filter((viewing) => !upcoming.includes(viewing));

  const list = (items: ClientViewing[]) => (
    <ul className="divide-y rounded-lg border bg-card">
      {items.map((viewing) => (
        <li key={viewing.id} className="flex items-start gap-3 p-4">
          <ViewingLine viewing={viewing} />
          {viewing.canCancel && (
            <Button variant="outline" onClick={() => setCancelling(viewing)}>
              Cancel
            </Button>
          )}
        </li>
      ))}
    </ul>
  );

  let body: React.ReactNode;
  if (viewings.error && !viewings.data) {
    body = (
      <SectionError
        error={viewings.error}
        onRetry={() => void viewings.refetch()}
      />
    );
  } else if (!viewings.data) {
    body = <Skeleton className="h-64 w-full" aria-label="Loading viewings" />;
  } else if (all.length === 0) {
    body = (
      <EmptyState
        icon={CalendarDays}
        title="No viewings yet"
        description="Open a listing and request a viewing; your agent confirms the time."
        action={
          <Button
            variant="outline"
            render={<Link href={PORTAL_PATHS.listings} />}
          >
            Browse listings
          </Button>
        }
      />
    );
  } else {
    body = (
      <div className="flex flex-col gap-8">
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">Upcoming</h2>
          {upcoming.length > 0 ? (
            list(upcoming)
          ) : (
            <p className="text-sm text-muted-foreground">Nothing booked.</p>
          )}
        </section>
        {past.length > 0 && (
          <section className="flex flex-col gap-3">
            <h2 className="text-lg font-semibold">Past and cancelled</h2>
            {list(past)}
          </section>
        )}
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-6">
      <Heading
        title="Viewings"
        text="To change a time, cancel and request again, or message your agent."
      />
      {body}
      {cancelling && (
        <CancelDialog
          viewing={cancelling}
          open
          onOpenChange={(open) => !open && setCancelling(null)}
        />
      )}
    </div>
  );
}

/** /portal/preferences: what the client is looking for (§2). */
export function PreferencesView() {
  const preferences = usePortalPreferences();
  const [editing, setEditing] = useState(false);
  const data = preferences.data?.preferences ?? null;
  const rows = data
    ? [
        {
          label: "Looking to",
          value:
            data.listingType === "SALE"
              ? "Buy"
              : data.listingType === "RENT"
                ? "Rent"
                : "Buy or rent",
        },
        {
          label: "Budget",
          value:
            data.minBudget || data.maxBudget
              ? [data.minBudget, data.maxBudget]
                  .map((amount) =>
                    amount
                      ? formatMoney({
                          amount,
                          currency: data.currency ?? "SGD",
                        })
                      : "any",
                  )
                  .join(" – ")
              : "Any",
        },
        {
          label: "Types",
          value:
            data.propertyTypes
              .map((type) => PROPERTY_TYPE_LABELS[type])
              .join(", ") || "Any",
        },
        { label: "Areas", value: data.areas.join(", ") || "Any" },
        {
          label: "Bedrooms",
          value: data.minBedrooms !== null ? `From ${data.minBedrooms}` : "Any",
        },
        { label: "Must-haves", value: data.mustHaves.join(", ") || "None" },
      ]
    : [];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <Heading
          title="Your preferences"
          text="What you're looking for. Your agent sees them too."
        />
        <Button onClick={() => setEditing(true)} disabled={!preferences.data}>
          <Settings2 aria-hidden="true" />
          {data ? "Edit preferences" : "Set preferences"}
        </Button>
      </div>
      {preferences.error && !preferences.data ? (
        <SectionError
          error={preferences.error}
          onRetry={() => void preferences.refetch()}
        />
      ) : !preferences.data ? (
        <Skeleton className="h-48 w-full" aria-label="Loading preferences" />
      ) : data ? (
        <dl className="divide-y rounded-lg border bg-card">
          {rows.map((row) => (
            <div
              key={row.label}
              className="grid gap-1 p-4 sm:grid-cols-[10rem_1fr]"
            >
              <dt className="text-sm text-muted-foreground">{row.label}</dt>
              <dd className="text-sm">{row.value}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <EmptyState
          icon={Settings2}
          title="No preferences yet"
          description="Tell us your budget, areas and the kind of home you want."
        />
      )}
      {preferences.data && (
        <ClientPreferencesSheet
          clientId=""
          preferences={data}
          open={editing}
          onOpenChange={setEditing}
          saveWith={savePortalPreferences}
          forClient
        />
      )}
    </div>
  );
}
