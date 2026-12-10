"use client";

import { ArrowLeft, Building, CalendarPlus } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "@/lib/toast";
import { EmptyState, SectionError } from "@/components/data-states";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { FormError } from "@/features/auth/components/form-error";
import { SubmitButton } from "@/features/auth/components/submit-button";
import { describeError } from "@/features/auth/error-messages";
import { useCurrentUser } from "@/features/auth/hooks/use-current-user";
import { formatFacts, formatListingPrice } from "@/features/properties/format";
import {
  LISTING_TYPE_LABELS,
  PROPERTY_TYPE_LABELS,
} from "@/features/properties/types";
import { fromInputParts, toInputParts } from "@/features/viewings/calendar";
import { ApiError } from "@/lib/api-error";
import { useListing, useRequestViewing } from "../api";
import { type ListingDetail as Listing, PORTAL_PATHS } from "../types";
import { SaveButton } from "./listing-card";

const VIEWING_MESSAGES: Record<string, string> = {
  VIEWING_TIME_CONFLICT: "That time is taken. Try another time.",
  VIEWING_IN_PAST: "Pick a time in the future.",
  PORTAL_LISTING_NOT_FOUND: "This listing is no longer available.",
  VIEWING_PROPERTY_UNAVAILABLE: "This listing is not open for viewings now.",
};

/** Tomorrow at 10:00, local time: a sensible first suggestion. */
function suggestedSlot() {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  date.setHours(10, 0, 0, 0);
  return toInputParts(date);
}

function RequestViewingSheet({
  listing,
  open,
  onOpenChange,
}: {
  listing: Listing;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const request = useRequestViewing();
  const [when, setWhen] = useState(suggestedSlot);
  const [problem, setProblem] = useState<string | null>(null);
  const today = toInputParts(new Date()).date;

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!when.date || !when.time) return setProblem("Choose a day and a time.");
    const scheduledAt = fromInputParts(when.date, when.time);
    if (new Date(scheduledAt).getTime() <= Date.now()) {
      return setProblem("Pick a time in the future.");
    }
    setProblem(null);
    request.mutate(
      { propertyId: listing.id, scheduledAt },
      {
        onSuccess: () => {
          toast.success("Viewing requested. Your agent will confirm it.");
          onOpenChange(false);
          router.push(PORTAL_PATHS.viewings);
        },
      },
    );
  };

  const apiMessage =
    request.error instanceof ApiError
      ? (VIEWING_MESSAGES[request.error.code] ??
        describeError(request.error).message)
      : request.error
        ? describeError(request.error).message
        : null;

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setWhen(suggestedSlot());
          setProblem(null);
          request.reset();
        }
        onOpenChange(next);
      }}
    >
      <SheetContent className="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle>Request a viewing</SheetTitle>
          <SheetDescription>
            {listing.title}. Your agent confirms the time or suggests another.
          </SheetDescription>
        </SheetHeader>
        <form noValidate onSubmit={submit} className="flex flex-col gap-6 px-4">
          {apiMessage && <FormError error={{ message: apiMessage }} />}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="viewing-day">Day</FieldLabel>
              <Input
                id="viewing-day"
                type="date"
                min={today}
                value={when.date}
                onChange={(event) =>
                  setWhen((current) => ({
                    ...current,
                    date: event.target.value,
                  }))
                }
              />
            </Field>
            <Field data-invalid={Boolean(problem) || undefined}>
              <FieldLabel htmlFor="viewing-time">Time</FieldLabel>
              <Input
                id="viewing-time"
                type="time"
                step={900}
                value={when.time}
                onChange={(event) =>
                  setWhen((current) => ({
                    ...current,
                    time: event.target.value,
                  }))
                }
              />
            </Field>
          </div>
          {problem && <FieldError>{problem}</FieldError>}
          <FieldDescription>Viewings take about 30 minutes.</FieldDescription>
          <SheetFooter className="px-0">
            <SubmitButton isPending={request.isPending}>
              Request viewing
            </SubmitButton>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}

/** One listing in full (client-portal.md §2). */
export function ListingDetail({ id }: { id: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const { data: user } = useCurrentUser();
  const listing = useListing(id);
  const [photo, setPhoto] = useState(0);
  const [requesting, setRequesting] = useState(false);

  if (listing.error) {
    return listing.error instanceof ApiError && listing.error.status === 404 ? (
      <EmptyState
        icon={Building}
        title="This listing is no longer available"
        description="It may have been sold or rented."
        action={
          <Button
            variant="outline"
            render={<Link href={PORTAL_PATHS.listings} />}
          >
            See other listings
          </Button>
        }
      />
    ) : (
      <SectionError
        error={listing.error}
        onRetry={() => void listing.refetch()}
      />
    );
  }
  if (!listing.data) {
    return <Skeleton className="h-96 w-full" aria-label="Loading listing" />;
  }
  const data = listing.data;
  const current = data.photos[photo] ?? data.photos[0];
  const facts = formatFacts(data);
  const canRequest = !user || user.role === "CLIENT";

  return (
    <div className="flex flex-col gap-6">
      <Button
        variant="ghost"
        className="-ml-3 w-fit"
        render={<Link href={PORTAL_PATHS.listings} />}
      >
        <ArrowLeft aria-hidden="true" />
        All listings
      </Button>
      {/* DOM order (photos, summary, details) is the phone order; on wide
          screens the summary sits beside both. */}
      <div className="grid gap-x-8 gap-y-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-4 lg:col-start-1 lg:row-start-1">
          <div className="aspect-[4/3] overflow-hidden rounded-lg bg-muted">
            {current ? (
              // eslint-disable-next-line @next/next/no-img-element -- signed CDN URLs
              <img
                src={current.large}
                alt={`${data.title}, photo ${photo + 1} of ${data.photos.length}`}
                className="size-full object-cover"
              />
            ) : (
              <div className="flex size-full items-center justify-center text-muted-foreground">
                <Building className="size-10" aria-hidden="true" />
              </div>
            )}
          </div>
          {data.photos.length > 1 && (
            <ul className="flex gap-2 overflow-x-auto pb-1" aria-label="Photos">
              {data.photos.map((item, index) => (
                <li key={item.thumbnail} className="shrink-0">
                  <button
                    type="button"
                    onClick={() => setPhoto(index)}
                    aria-label={`Show photo ${index + 1}`}
                    aria-current={index === photo ? "true" : undefined}
                    className="block h-16 w-24 overflow-hidden rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring/50 aria-[current=true]:ring-2 aria-[current=true]:ring-primary"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element -- signed CDN URLs */}
                    <img
                      src={item.thumbnail}
                      alt=""
                      className="size-full object-cover"
                    />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <aside className="flex flex-col gap-4 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <div className="flex flex-col gap-1">
            <p className="text-sm text-muted-foreground">
              {LISTING_TYPE_LABELS[data.listingType]} ·{" "}
              {PROPERTY_TYPE_LABELS[data.propertyType]}
            </p>
            <h1 className="text-2xl font-semibold">{data.title}</h1>
            <p className="text-2xl font-semibold tabular-nums">
              {formatListingPrice(data.price, data.listingType)}
            </p>
            {facts && <p className="text-sm text-muted-foreground">{facts}</p>}
            <p className="text-sm text-muted-foreground">
              {[data.street, data.district, data.city]
                .filter(Boolean)
                .join(", ")}
            </p>
            {data.yearBuilt && (
              <p className="text-sm text-muted-foreground">
                Built {data.yearBuilt}
              </p>
            )}
          </div>
          {canRequest && (
            <div className="flex flex-wrap gap-2">
              <Button
                onClick={() =>
                  user
                    ? setRequesting(true)
                    : router.push(
                        `/sign-in?next=${encodeURIComponent(pathname)}`,
                      )
                }
              >
                <CalendarPlus aria-hidden="true" />
                Request a viewing
              </Button>
              <SaveButton propertyId={data.id} variant="full" />
            </div>
          )}
          {!user && (
            <p className="text-sm text-muted-foreground">
              Sign in or create an account to save homes and book viewings.
            </p>
          )}
          {data.agent && (
            <div className="flex items-center gap-3 rounded-lg border bg-card p-4">
              <Avatar className="size-10">
                {data.agent.avatarUrl && (
                  <AvatarImage src={data.agent.avatarUrl} alt="" />
                )}
                <AvatarFallback>
                  {data.agent.name
                    .split(" ")
                    .map((part) => part[0])
                    .join("")
                    .slice(0, 2)}
                </AvatarFallback>
              </Avatar>
              <div className="flex flex-col">
                <span className="text-sm font-medium">{data.agent.name}</span>
                <span className="text-xs text-muted-foreground">
                  Listing agent
                </span>
              </div>
            </div>
          )}
        </aside>
        <div className="flex min-w-0 flex-col gap-4 lg:col-start-1 lg:row-start-2">
          {data.description && (
            <section className="flex flex-col gap-2">
              <h2 className="text-lg font-semibold">About this home</h2>
              <p className="text-sm whitespace-pre-line">{data.description}</p>
            </section>
          )}
          {data.features.length > 0 && (
            <section className="flex flex-col gap-2">
              <h2 className="text-lg font-semibold">Features</h2>
              <ul className="flex flex-wrap gap-2">
                {data.features.map((feature) => (
                  <li
                    key={feature}
                    className="rounded-full border px-3 py-1 text-sm"
                  >
                    {feature}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
      {user?.role === "CLIENT" && (
        <RequestViewingSheet
          listing={data}
          open={requesting}
          onOpenChange={setRequesting}
        />
      )}
    </div>
  );
}
