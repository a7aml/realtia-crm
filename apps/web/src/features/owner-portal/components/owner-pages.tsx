"use client";

import {
  ArrowLeft,
  Building,
  CalendarDays,
  FileText,
  HandCoins,
  MessageSquare,
} from "lucide-react";
import Link from "next/link";
import { useId, useState } from "react";
import { cn } from "cn";
import { EmptyState, SectionError } from "@/components/data-states";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  DOCUMENT_TYPE_LABELS,
  formatFileSize,
} from "@/features/documents/types";
import { PROGRESS } from "@/features/portal/components/client-deals";
import {
  AgentCard,
  badgeOf,
  ContractCard,
  DocumentLine,
  DocumentUploader,
  Heading,
  LINK,
  OfferList,
} from "@/features/portal/components/portal-parts";
import { formatFacts, formatListingPrice } from "@/features/properties/format";
import { formatDue } from "@/features/tasks/due";
import { ApiError } from "@/lib/api-error";
import { formatDate, formatMoney } from "@/lib/format";
import {
  DEAL_STAGE,
  PROPERTY_STATUS,
  VIEWING_STATUS,
} from "@/lib/status-colors";
import {
  ownerContractLink,
  ownerDocumentLink,
  useOwnerDocuments,
  useOwnerHome,
  useOwnerProperties,
  useOwnerProperty,
  useOwnerViewings,
  useUploadOwnerDocument,
} from "../api";
import {
  OWNER_PATHS,
  OWNER_UPLOAD_TYPES,
  type OwnerDeal,
  type OwnerPropertyCard,
  type OwnerViewing,
  partyName,
} from "../types";

const propertyHref = (id: string) => `${OWNER_PATHS.properties}/${id}`;

const plural = (count: number, word: string) =>
  `${count} ${word}${count === 1 ? "" : "s"}`;

function PropertyCard({ property }: { property: OwnerPropertyCard }) {
  const status = PROPERTY_STATUS[property.status];
  const facts = formatFacts(property);
  return (
    <article className="relative flex h-full flex-col overflow-hidden rounded-lg border bg-card">
      <div className="aspect-[4/3] bg-muted">
        {property.cover ? (
          // eslint-disable-next-line @next/next/no-img-element -- signed CDN URLs
          <img
            src={property.cover.thumbnail}
            alt=""
            loading="lazy"
            className="size-full object-cover"
          />
        ) : (
          <div className="flex size-full items-center justify-center text-muted-foreground">
            <Building className="size-8" aria-hidden="true" />
          </div>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-1 p-4">
        <div className="flex items-start justify-between gap-2">
          <p className="text-lg font-semibold tabular-nums">
            {formatListingPrice(property.price, property.listingType)}
          </p>
          <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
        </div>
        <h3 className="text-sm font-medium">
          <Link
            href={propertyHref(property.id)}
            className="rounded-sm outline-none after:absolute after:inset-0 focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            {property.title}
          </Link>
        </h3>
        <p className="text-sm text-muted-foreground">{property.addressLine}</p>
        {facts && <p className="text-sm text-muted-foreground">{facts}</p>}
        <p className="mt-auto pt-2 text-xs text-muted-foreground">
          {plural(property.upcomingViewings, "upcoming viewing")} ·{" "}
          {plural(property.openDeals, "open deal")}
        </p>
      </div>
    </article>
  );
}

function PropertyGrid({ properties }: { properties: OwnerPropertyCard[] }) {
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {properties.map((property) => (
        <li key={property.id}>
          <PropertyCard property={property} />
        </li>
      ))}
    </ul>
  );
}

function ViewingLine({
  viewing,
  showProperty = true,
}: {
  viewing: OwnerViewing;
  showProperty?: boolean;
}) {
  const status = VIEWING_STATUS[viewing.status];
  return (
    <li className="flex flex-col gap-1 p-4">
      <span className="flex flex-wrap items-center gap-2">
        {showProperty ? (
          <Link
            href={propertyHref(viewing.propertyId)}
            className={`text-sm font-medium ${LINK}`}
          >
            {viewing.propertyTitle}
          </Link>
        ) : (
          <span className="text-sm font-medium">
            {formatDue(viewing.scheduledAt)}
          </span>
        )}
        <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
      </span>
      <span className="text-sm text-muted-foreground">
        {showProperty && `${formatDue(viewing.scheduledAt)} · `}
        {viewing.durationMinutes} min · with {viewing.agentName}
      </span>
    </li>
  );
}

const isUpcoming = (viewing: OwnerViewing, now: number) =>
  (viewing.status === "REQUESTED" || viewing.status === "CONFIRMED") &&
  new Date(viewing.scheduledAt).getTime() >= now;

/** Upcoming soonest first, then the rest newest first. */
function ViewingSections({
  viewings,
  now,
  showProperty = true,
}: {
  viewings: OwnerViewing[];
  now: number;
  showProperty?: boolean;
}) {
  const upcoming = viewings.filter((v) => isUpcoming(v, now)).reverse();
  const past = viewings.filter((v) => !isUpcoming(v, now));
  const list = (items: OwnerViewing[]) => (
    <ul className="divide-y rounded-lg border bg-card">
      {items.map((viewing) => (
        <ViewingLine
          key={viewing.id}
          viewing={viewing}
          showProperty={showProperty}
        />
      ))}
    </ul>
  );
  return (
    <div className="flex flex-col gap-6">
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

/** /owner: what needs their attention (owner-portal.md §2). */
export function OwnerHomeView() {
  const home = useOwnerHome();
  if (home.error && !home.data) {
    return (
      <SectionError error={home.error} onRetry={() => void home.refetch()} />
    );
  }
  if (!home.data)
    return <Skeleton className="h-96 w-full" aria-label="Loading" />;
  const data = home.data;
  const upcoming = data.properties.reduce(
    (sum, property) => sum + property.upcomingViewings,
    0,
  );
  return (
    <div className="flex flex-col gap-8">
      <Heading
        title={`Welcome, ${data.me.firstName}`}
        text="Your properties, their viewings, offers and contracts."
      />
      <AgentCard
        agent={data.me.agent}
        messagesHref={OWNER_PATHS.messages}
        missing="Your agent will show here once one is assigned to you."
      />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            label: "Properties",
            value: data.properties.length,
            href: OWNER_PATHS.properties,
            icon: Building,
          },
          {
            label: "Upcoming viewings",
            value: upcoming,
            href: OWNER_PATHS.viewings,
            icon: CalendarDays,
          },
          {
            label: "Offers waiting",
            value: data.pendingOffers.length,
            href: OWNER_PATHS.properties,
            icon: HandCoins,
          },
          {
            label: "Unread messages",
            value: data.unreadMessages,
            href: OWNER_PATHS.messages,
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
      {data.pendingOffers.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">
            Offers waiting for an answer
          </h2>
          <ul className="divide-y rounded-lg border bg-card">
            {data.pendingOffers.map((offer) => (
              <li
                key={offer.dealId}
                className="flex flex-wrap items-center justify-between gap-2 p-4"
              >
                <span className="flex min-w-0 flex-col">
                  <Link
                    href={propertyHref(offer.propertyId)}
                    className={`text-sm font-medium ${LINK}`}
                  >
                    {offer.propertyTitle}
                  </Link>
                  <span className="text-xs text-muted-foreground">
                    {offer.madeBy === "OWNER"
                      ? "Your offer"
                      : `From a ${partyName(offer.dealType)}`}
                    {offer.expiresAt &&
                      ` · open until ${formatDate(offer.expiresAt)}`}
                  </span>
                </span>
                <span className="text-sm font-medium tabular-nums">
                  {formatMoney(offer.amount)}
                </span>
              </li>
            ))}
          </ul>
          <p className="text-sm text-muted-foreground">
            To accept, counter or reject, message your agent.
          </p>
        </section>
      )}
      {data.endingContracts.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">Tenancies ending soon</h2>
          <ul className="divide-y rounded-lg border bg-card">
            {data.endingContracts.map((contract) => (
              <li
                key={contract.propertyId}
                className="flex flex-wrap items-center justify-between gap-2 p-4"
              >
                <Link
                  href={propertyHref(contract.propertyId)}
                  className={`text-sm font-medium ${LINK}`}
                >
                  {contract.propertyTitle}
                </Link>
                <span className="text-sm text-muted-foreground">
                  Ends {formatDate(contract.endDate)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {data.nextViewings.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">Next viewings</h2>
          <ul className="divide-y rounded-lg border bg-card">
            {data.nextViewings.map((viewing) => (
              <ViewingLine key={viewing.id} viewing={viewing} />
            ))}
          </ul>
        </section>
      )}
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Your properties</h2>
        {data.properties.length > 0 ? (
          <PropertyGrid properties={data.properties} />
        ) : (
          <p className="text-sm text-muted-foreground">
            Your agent has not listed a property for you yet.
          </p>
        )}
      </section>
    </div>
  );
}

/** /owner/properties: their live properties, any status (decision 7). */
export function OwnerPropertiesView() {
  const properties = useOwnerProperties();
  let body: React.ReactNode;
  if (properties.error && !properties.data) {
    body = (
      <SectionError
        error={properties.error}
        onRetry={() => void properties.refetch()}
      />
    );
  } else if (!properties.data) {
    body = <Skeleton className="h-64 w-full" aria-label="Loading properties" />;
  } else if (properties.data.length === 0) {
    body = (
      <EmptyState
        icon={Building}
        title="No properties yet"
        description="When your agent lists a property for you, it shows here."
      />
    );
  } else {
    body = <PropertyGrid properties={properties.data} />;
  }
  return (
    <div className="flex flex-col gap-6">
      <Heading
        title="Your properties"
        text="Read only: to change a price or a detail, message your agent."
      />
      {body}
    </div>
  );
}

function DealSection({ deal }: { deal: OwnerDeal }) {
  const stage = badgeOf(DEAL_STAGE, deal.stage);
  const party = partyName(deal.dealType);
  const reached = PROGRESS.indexOf(deal.stage);
  return (
    <article className="flex flex-col gap-4 rounded-lg border p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-medium">
          {deal.dealType === "RENT" ? "Rental to a tenant" : "Sale to a buyer"}
        </h3>
        <StatusBadge tone={stage.tone}>{stage.label}</StatusBadge>
        <span className="text-xs text-muted-foreground">
          since {formatDate(deal.createdAt)}
        </span>
      </div>
      {reached >= 0 && (
        <ol className="grid grid-cols-6 gap-1" aria-label="Progress">
          {PROGRESS.map((step, index) => (
            <li key={step} className="flex flex-col gap-1">
              <span
                className={cn(
                  "h-1.5 rounded-full",
                  index <= reached ? "bg-primary" : "bg-muted",
                )}
              />
              <span
                className={cn(
                  "truncate text-xs",
                  index === reached ? "font-medium" : "text-muted-foreground",
                )}
                aria-current={index === reached ? "step" : undefined}
              >
                {badgeOf(DEAL_STAGE, step).label}
              </span>
            </li>
          ))}
        </ol>
      )}
      <div className="flex flex-col gap-2">
        <h4 className="text-sm font-semibold">Offers</h4>
        {deal.offers.length > 0 ? (
          <OfferList
            offers={deal.offers}
            partyOf={(madeBy) =>
              madeBy === "OWNER" ? "your offer" : `from the ${party}`
            }
          />
        ) : (
          <p className="text-sm text-muted-foreground">No offers yet.</p>
        )}
      </div>
      {deal.contract && (
        <div className="flex flex-col gap-2">
          <h4 className="text-sm font-semibold">Contract</h4>
          <ContractCard
            contract={deal.contract}
            download={() => ownerContractLink(deal.id)}
          />
        </div>
      )}
    </article>
  );
}

/** /owner/properties/:id: viewings, deals, offers, contracts (§2). */
export function OwnerPropertyView({ id }: { id: string }) {
  const property = useOwnerProperty(id);
  // Fixed per load, so "upcoming" does not shift while the page is open.
  const [now] = useState(() => Date.now());
  if (property.error) {
    return property.error instanceof ApiError &&
      property.error.status === 404 ? (
      <EmptyState
        icon={Building}
        title="Property not found"
        description="It may have been removed by your agent."
      />
    ) : (
      <SectionError
        error={property.error}
        onRetry={() => void property.refetch()}
      />
    );
  }
  if (!property.data)
    return <Skeleton className="h-96 w-full" aria-label="Loading property" />;
  const data = property.data;
  const status = PROPERTY_STATUS[data.status];
  const facts = formatFacts(data);
  // A big first photo needs four more beside it to fill its rows.
  const featured = data.photos.length >= 5;
  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-2">
        <Button
          variant="ghost"
          className="-ml-3 w-fit"
          render={<Link href={OWNER_PATHS.properties} />}
        >
          <ArrowLeft aria-hidden="true" />
          All properties
        </Button>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold">{data.title}</h1>
          <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
        </div>
        <p className="text-sm text-muted-foreground">
          {[data.addressLine, data.district, data.city, data.postalCode]
            .filter(Boolean)
            .join(", ")}
        </p>
        <p className="text-lg font-semibold tabular-nums">
          {formatListingPrice(data.price, data.listingType)}
        </p>
        {facts && <p className="text-sm text-muted-foreground">{facts}</p>}
      </div>
      {data.photos.length > 0 && (
        <ul
          className={cn(
            "grid grid-cols-2 gap-2",
            featured ? "sm:grid-cols-4" : "sm:grid-cols-3",
          )}
        >
          {data.photos.slice(0, 8).map((photo, index) => (
            <li
              key={photo.thumbnail}
              className={cn(
                "overflow-hidden rounded-md bg-muted",
                index === 0 && featured && "col-span-2 row-span-2",
              )}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- signed CDN URLs */}
              <img
                src={index === 0 && featured ? photo.medium : photo.thumbnail}
                alt=""
                loading="lazy"
                className="aspect-[4/3] size-full object-cover"
              />
            </li>
          ))}
        </ul>
      )}
      {data.description && (
        <p className="text-sm whitespace-pre-line">{data.description}</p>
      )}
      <AgentCard
        agent={data.agent}
        label="Listing agent"
        messagesHref={OWNER_PATHS.messages}
        missing="No agent is handling this property right now. Contact the agency."
      />
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Deals and offers</h2>
        {data.deals.length > 0 ? (
          <>
            {data.deals.map((deal) => (
              <DealSection key={deal.id} deal={deal} />
            ))}
            <p className="text-sm text-muted-foreground">
              To accept, counter or reject an offer, message your agent.
            </p>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">No deals yet.</p>
        )}
      </section>
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Viewings</h2>
        {data.viewings.length > 0 ? (
          <ViewingSections
            viewings={data.viewings}
            now={now}
            showProperty={false}
          />
        ) : (
          <p className="text-sm text-muted-foreground">No viewings yet.</p>
        )}
      </section>
    </div>
  );
}

/** /owner/viewings: on all their properties, never who is viewing (§2). */
export function OwnerViewingsView() {
  const viewings = useOwnerViewings();
  const [now] = useState(() => Date.now());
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
  } else if (viewings.data.length === 0) {
    body = (
      <EmptyState
        icon={CalendarDays}
        title="No viewings yet"
        description="Viewings your agent books on your properties show here."
      />
    );
  } else {
    body = <ViewingSections viewings={viewings.data} now={now} />;
  }
  return (
    <div className="flex flex-col gap-6">
      <Heading
        title="Viewings"
        text="Viewings on your properties. Your agent books and confirms them."
      />
      {body}
    </div>
  );
}

const OWN_RECORD = "own";

function Uploader() {
  const id = useId();
  const upload = useUploadOwnerDocument();
  const properties = useOwnerProperties();
  const [target, setTarget] = useState<string>(OWN_RECORD);
  const items = [
    { value: OWN_RECORD, label: "Your record" },
    ...(properties.data ?? []).map((property) => ({
      value: property.id,
      label: property.title,
    })),
  ];
  return (
    <DocumentUploader
      types={OWNER_UPLOAD_TYPES}
      upload={(input, done) =>
        upload.mutate(
          { ...input, propertyId: target === OWN_RECORD ? null : target },
          { onSuccess: (doc) => done(doc.fileName) },
        )
      }
      isPending={upload.isPending}
      error={upload.error}
      reset={upload.reset}
      successText={(fileName) => `${fileName} uploaded. Your agent can see it.`}
      extra={
        <Field className="w-48">
          <FieldLabel htmlFor={`${id}-target`} className="sr-only">
            For
          </FieldLabel>
          <Select
            items={items}
            value={target}
            onValueChange={(next) => setTarget(String(next))}
          >
            <SelectTrigger
              id={`${id}-target`}
              aria-label="For"
              className="w-full"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {items.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      }
    />
  );
}

/** /owner/documents: their record, their properties, signed contracts. */
export function OwnerDocumentsView() {
  const documents = useOwnerDocuments();
  let body: React.ReactNode;
  if (documents.error && !documents.data) {
    body = (
      <SectionError
        error={documents.error}
        onRetry={() => void documents.refetch()}
      />
    );
  } else if (!documents.data) {
    body = <Skeleton className="h-48 w-full" aria-label="Loading documents" />;
  } else if (documents.data.length === 0) {
    body = (
      <EmptyState
        icon={FileText}
        title="No documents yet"
        description="Upload your ID or a title deed for your agent; signed contracts appear here too."
      />
    );
  } else {
    body = (
      <ul className="divide-y rounded-lg border bg-card">
        {documents.data.map((doc) => (
          <DocumentLine
            key={doc.id}
            fileName={doc.fileName}
            details={[
              doc.contractFile
                ? "Signed contract"
                : DOCUMENT_TYPE_LABELS[doc.type],
              doc.propertyTitle ?? "Your record",
              formatFileSize(doc.sizeBytes),
              doc.byYou ? "Uploaded by you" : `From ${doc.uploadedBy}`,
              formatDate(doc.createdAt),
            ]}
            download={() => ownerDocumentLink(doc.id)}
          />
        ))}
      </ul>
    );
  }
  return (
    <div className="flex flex-col gap-6">
      <Heading
        title="Your documents"
        text="Files on your record and your properties, and signed contracts. Download links work for 5 minutes."
      />
      <Uploader />
      {body}
    </div>
  );
}
